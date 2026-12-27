// Starts a phone call with our Sarvam voice agent, and reads how it went. Server only.
// The address and the key are not the ones callSarvam() uses.
import { indianPhone, rupees, type CallRequest, type CallResult, type CallStatus } from "./calls";
import { APP_URL } from "./config";
import { toIndia } from "./indiaTime";
import { StoreError } from "./store";

const TIMEOUT_MS = 15_000;
const PRETEND_MS = 8_000;
const FIRST_HOUR = 9;
const LAST_HOUR = 20; // 8 PM, India time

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

/** Only "npm run dev" pretends. In a build, NODE_ENV is always "production". */
export const pretending = () => process.env.NODE_ENV === "development";

/** Throws a sentence for the user when this call may not be made. */
export function checkMayCall({ phone }: CallRequest): void {
  if (pretending()) return;
  const set = settings();
  if (!set) throw new StoreError("Calls are not set up yet.", 503);
  // The site is public, so without this list a stranger could phone anyone with our number.
  if (!set.allowed.includes(phone)) {
    throw new StoreError("This is a test version. Nirvah can only call numbers that agreed to take part.", 403);
  }
  const hour = Number(toIndia(Date.now()).slice(11, 13));
  if (hour < FIRST_HOUR || hour >= LAST_HOUR) throw new StoreError("Nirvah only calls people between 9 AM and 8 PM.", 403);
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

const amountsIn = (price: string) => (price.replace(/(\d),(?=\d)/g, "$1").match(/\d+(\.\d+)?/g) ?? []).map(Number);

function readOutputs(outputs: Record<string, unknown>, maxPrice: unknown): CallResult {
  const said = words(outputs[OUTPUTS.outcome], 20).toLowerCase();
  const needsUser = yesOrNo(outputs[OUTPUTS.needsUser]);
  const agreedTime = words(outputs[OUTPUTS.agreedTime], 80);
  const price = words(outputs[OUTPUTS.price], 80);
  const amounts = amountsIn(price);
  const plain = /^₹?\s*[\d,]+$/.test(price) && amounts.length === 1;
  const result = { agreedTime, price: plain ? rupees(amounts[0]) : price, note: words(outputs[OUTPUTS.note], 200) };

  const agreed = said === "yes" && agreedTime !== "" && amounts.length > 0;
  // The agent has its own limit. This one holds even if someone talks it out of that.
  const withinLimit = typeof maxPrice === "number" && amounts.every((amount) => amount <= maxPrice);
  const clear = needsUser !== null && (said === "no" || (agreed && withinLimit));
  return clear
    ? { outcome: said as "yes" | "no", ...result, needsUser }
    : { outcome: "unclear", ...result, needsUser: true };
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

// ---- Pretend calls, on a laptop ----

/** What Sarvam would send 8 seconds later. The name of the contact picks the ending. */
export async function pretendCall({ contactName, preferredTime, maxPrice }: CallRequest, callId: string): Promise<unknown> {
  if (!pretending()) throw new Error("Pretend calls only work on a laptop.");
  await new Promise((done) => setTimeout(done, PRETEND_MS));
  const about = { webhook_config: { metadata: { call_id: callId, max_price: maxPrice } } };
  const connected = (final_agent_variables: object) => ({ ...about, status: "connected", final_agent_variables });
  switch (contactName.toLowerCase()) {
    case "no": return connected({ outcome: "no", agreed_time: "", price: "", note: "Out of town this week.", needs_user: "false" });
    case "expensive": return connected({ outcome: "unclear", agreed_time: preferredTime, price: String(maxPrice * 3), note: "Would not go lower.", needs_user: "true" });
    case "busy": return { ...about, status: "busy" };
    case "nobody": return { ...about, status: "no_answer" };
    case "failed": return { ...about, status: "failed" };
    default: return connected({ outcome: "yes", agreed_time: preferredTime, price: String(Math.min(300, maxPrice)), note: "", needs_user: "false" });
  }
}
