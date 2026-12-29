// Starts a phone call with our Sarvam voice agent, and reads how it went. Server only.
// The address and the key are not the ones callSarvam() uses.
import { createHash, timingSafeEqual } from "node:crypto";
import { indianPhone, isAgreed, rupees, totalIn, type CallRequest, type CallResult, type CallStatus, type CallView } from "./calls";
import { APP_URL } from "./config";
import { countCode, forgetCodes } from "./callStore";
import { toIndia } from "./indiaTime";
import { StoreError } from "./store";

const TIMEOUT_MS = 15_000;
const PRETEND_MS = 8_000;
const FIRST_HOUR = 9;
const LAST_HOUR = 24; // midnight, India time
const SHORTEST_CODE = 8;

/** The names of the agent's variables in Sarvam. They must be the same as in the agent itself. */
const agentVariables = (request: CallRequest) => ({
  owner_name: request.ownerName,
  contact_name: request.contactName,
  task: request.task,
  area: request.area,
  preferred_time: request.preferredTime,
  max_price: String(request.maxPrice),
});
const OUTPUTS = { outcome: "outcome", agreedTime: "agreed_time", price: "price", note: "note", needsUser: "needs_user" } as const;

interface Settings {
  key: string; org: string; workspace: string; app: string; version: number;
  connection: string; from: string; secret: string; allowed: string[];
}

/** Null when one is missing, and everywhere except on the live site, so no other copy of the app can phone anyone. */
function settings(): Settings | null {
  const { env } = process;
  if (env.VERCEL_ENV !== "production") return null;
  const found = {
    key: env.CALL_API_KEY, org: env.CALL_ORG_ID, workspace: env.CALL_WORKSPACE_ID, app: env.CALL_APP_ID,
    version: Number(env.CALL_APP_VERSION || NaN), connection: env.CALL_CONNECTION_ID, from: env.CALL_FROM_NUMBER,
    secret: env.CALL_WEBHOOK_SECRET,
    allowed: (env.CALL_ALLOWED_NUMBERS ?? "").split(/[,;\n]/).flatMap((number) => indianPhone(number) ?? []),
  };
  return Object.values(found).every(Boolean) && Number.isInteger(found.version) ? (found as Settings) : null;
}

/** "npm run dev" and the previews on Vercel pretend. The live site never does. */
export const pretending = () =>
  process.env.VERCEL_ENV !== "production" && (process.env.NODE_ENV === "development" || process.env.VERCEL_ENV === "preview");

/** Without this the button is not shown at all. */
export const callsReady = () => pretending() || settings() !== null;

/** The passcode for judges. One that is missing or too short counts as none, and then only our list may be called. */
function judgeCode(): string | null {
  const code = process.env.CALL_JUDGE_CODE?.trim() ?? "";
  return code.length >= SHORTEST_CODE ? code : null;
}

/** Whether every call needs the passcode. */
export const needsCode = () => judgeCode() !== null;

/** Throws a sentence for the user when this call may not be made. */
export function checkMayCall({ phone }: CallRequest): void {
  const set = settings();
  if (!set) throw new StoreError("Calls are not set up yet.", 503);
  const hour = Number(toIndia(Date.now()).slice(11, 13));
  if (hour < FIRST_HOUR || hour >= LAST_HOUR) throw new StoreError("Nirvah only calls people between 9 AM and 12 AM.", 403);
  // The site is public, so without the passcode or this list a stranger could phone anyone with our number.
  if (!needsCode() && !set.allowed.includes(phone)) {
    throw new StoreError("This is a test version. Nirvah can only call numbers that agreed to take part.", 403);
  }
}

const digest = (code: string) => createHash("sha256").update(code).digest();

/** Throws unless the passcode is right and the person agreed. The code is never saved or logged. */
export async function checkJudge({ phone }: CallRequest, sent: { code?: unknown; agreed?: unknown }, address: string): Promise<void> {
  const right = judgeCode();
  if (right === null) return;
  const code = typeof sent.code === "string" ? sent.code.trim() : "";
  if (!code) throw new StoreError("Type the passcode.", 400);
  if (sent.agreed !== true) throw new StoreError("Ask them first, then tick this.", 400);
  if (!/^\+91[6-9]/.test(phone)) throw new StoreError("Nirvah only calls Indian mobile numbers.", 400);
  // Counted before comparing, so many guesses at the same moment can't slip past the limit.
  await countCode(address);
  if (!timingSafeEqual(digest(code), digest(right))) throw new StoreError("That passcode is wrong. Nobody was called.", 403);
  await forgetCodes(address);
}

/**
 * Rings the number once. It never tries again, because that could ring someone twice.
 * Without an answer from Sarvam the call may still have started, so that is not an error: the result says how it went.
 */
export async function startCall(request: CallRequest, callId: string): Promise<void> {
  const set = settings();
  if (!set) throw new StoreError("Calls are not set up yet.", 503);
  const path = `orgs/${encodeURIComponent(set.org)}/workspaces/${encodeURIComponent(set.workspace)}/outbounds`;
  const body = {
    app_config: {
      app_id: set.app,
      app_version: set.version,
      connection_config: { connection_id: set.connection, agent_phone_number: set.from },
      agent_variables: agentVariables(request),
    },
    user_config: { user_phone_number: request.phone },
    webhook_config: {
      url: `${APP_URL}/api/calls/result/${encodeURIComponent(set.secret)}`,
      metadata: { call_id: callId, max_price: request.maxPrice },
    },
  };
  let response: Response;
  try {
    response = await fetch(`https://apps.sarvam.ai/api/outbounds/v1/${path}`, {
      method: "POST",
      headers: { "X-API-Key": set.key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    console.error("Sarvam did not say whether the call started.");
    return;
  }
  if (!response.ok) {
    // Its answer can repeat the phone number, so only the status is logged.
    console.error(`Sarvam did not start the call: ${response.status}`);
    throw new StoreError("The call could not be started. Try again in a few minutes.", 502);
  }
}

// ---- The result ----

const STATUSES: Record<string, Exclude<CallStatus, "calling">> = {
  connected: "finished", no_answer: "no_answer", busy: "busy", failed: "failed",
};
const PHONE_NUMBER = /(?<!\d)(?:\+?91[\s-]?|0)?[6-9](?:[\s-]?\d){9}(?!\d)/g;
const EMPTY = /^(na|n\/a|none|null|undefined|unknown|not specified|-+)?$/i;

/** Values the agent wrote come as text, and may be missing or anything else. */
function words(value: unknown, max: number): string {
  if (typeof value !== "string" && typeof value !== "number") return "";
  const text = String(value)
    .replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966))
    .replace(PHONE_NUMBER, "(number removed)")
    .replace(/\s+/g, " ")
    .trim();
  return EMPTY.test(text) ? "" : text.slice(0, max);
}

function yesOrNo(value: unknown): boolean | null {
  const text = String(value ?? "").trim().toLowerCase();
  if (["true", "yes", "1"].includes(text)) return true;
  return ["false", "no", "0"].includes(text) ? false : null;
}

function readOutputs(outputs: Record<string, unknown>, maxPrice: unknown): CallResult {
  const said = words(outputs[OUTPUTS.outcome], 20).toLowerCase();
  const needsUser = yesOrNo(outputs[OUTPUTS.needsUser]);
  const agreedTime = words(outputs[OUTPUTS.agreedTime], 80);
  const price = words(outputs[OUTPUTS.price], 80);
  const total = totalIn(price);
  const result = { agreedTime, price: total ? rupees(total) : price, note: words(outputs[OUTPUTS.note], 200) };

  if (needsUser !== null && said === "no") return { outcome: "no", ...result, needsUser };
  // The agent has its own limit. This one holds even if someone talks it out of that.
  const yes: CallResult = { outcome: "yes", ...result, needsUser: needsUser ?? true };
  const agreed = needsUser !== null && said === "yes" && typeof maxPrice === "number" && isAgreed(yes, maxPrice);
  return agreed ? yes : { outcome: "unclear", ...result, needsUser: true };
}

/** What Sarvam sent about a call, or null when it is not about one of ours. */
export function readResult(payload: unknown): { callId: string; status: Exclude<CallStatus, "calling">; result: CallResult | null } | null {
  const { status, final_agent_variables: outputs, webhook_config: webhook } = (payload ?? {}) as {
    status?: unknown; final_agent_variables?: unknown; webhook_config?: { metadata?: { call_id?: unknown; max_price?: unknown } | null } | null;
  };
  const callId = webhook?.metadata?.call_id;
  if (typeof callId !== "string" || typeof status !== "string" || !Object.hasOwn(STATUSES, status)) return null;
  if (status !== "connected") return { callId, status: STATUSES[status], result: null };
  const given = outputs && typeof outputs === "object" ? (outputs as Record<string, unknown>) : {};
  return { callId, status: "finished", result: readOutputs(given, webhook?.metadata?.max_price) };
}

/** The secret in our own address is the only proof that a result comes from Sarvam. */
export const webhookSecret = () => settings()?.secret ?? null;

// ---- Pretend calls, on a laptop and on a preview ----

// The id itself holds how the call will end, because the copies of a preview share no memory.
const PRETEND = "pretend-";
interface Pretend { endsAt: number; contact: string; time: string; max: number }

export function pretendCall({ contactName, preferredTime, maxPrice }: CallRequest): string {
  if (!pretending()) throw new Error("Pretend calls never happen on the live site.");
  const call: Pretend = { endsAt: Date.now() + PRETEND_MS, contact: contactName.toLowerCase(), time: preferredTime, max: maxPrice };
  return PRETEND + Buffer.from(JSON.stringify(call)).toString("base64url");
}

/** How a pretend call stands, or null for any other id. The name of the contact picks the ending. */
export function readPretend(id: string): CallView | null {
  if (!pretending() || !id.startsWith(PRETEND)) return null;
  const { endsAt, contact, time, max } = JSON.parse(Buffer.from(id.slice(PRETEND.length), "base64url").toString()) as Pretend;
  if (Date.now() < endsAt) return { id, status: "calling", result: null };
  const connected = (outputs: object) => ({ status: "connected", final_agent_variables: outputs });
  const endings: Record<string, object> = {
    no: connected({ outcome: "no", agreed_time: "", price: "", note: "Out of town this week.", needs_user: "false" }),
    expensive: connected({ outcome: "unclear", agreed_time: time, price: String(max * 3), note: "Would not go lower.", needs_user: "true" }),
    address: connected({ outcome: "yes", agreed_time: time, price: String(Math.min(300, max)), note: "They need the full address.", needs_user: "true" }),
    busy: { status: "busy" },
    nobody: { status: "no_answer" },
    failed: { status: "failed" },
  };
  const yes = connected({ outcome: "yes", agreed_time: time, price: String(Math.min(300, max)), note: "", needs_user: "false" });
  const sent = { ...(Object.hasOwn(endings, contact) ? endings[contact] : yes), webhook_config: { metadata: { call_id: id, max_price: max } } };
  const ended = readResult(sent);
  return ended && { id, status: ended.status, result: ended.result };
}
