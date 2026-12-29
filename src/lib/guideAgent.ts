// Asks our agent on Sarvam's Managed Agents to look something up on the web. Server only.
// The address and the key are not the ones callSarvam() uses.
import type { AskLanguage } from "./asks";
import { GUIDE_MS, readGuide, type GuideView } from "./guide";
import { indiaDay } from "./indiaTime";
import { DAY_SECONDS, StoreError, database, hashOf, looksLikeCode, randomCode, type Key } from "./store";

const BASE = "https://chat.sarvamclaw.sarvam.ai";
const TIMEOUT_MS = 12_000;
const A_DAY_EACH = 5;
const A_DAY = 60;

const KEYS = {
  guide: (id: string): Key => `nirvah:guide:${id}`, // SavedGuide
  each: (address: string): Key => `nirvah:guide-count:${address}`,
  all: (): Key => `nirvah:guide-count:all:${indiaDay(Date.now())}`,
};

/** Sarvam's own ids stay here. The screen only gets our random one. */
interface SavedGuide { session: string; turn: string; startedAt: number }

const LANGUAGE: Record<AskLanguage, string> = {
  "en-IN": "English", "hi-IN": "Hindi", "bn-IN": "Bengali", "gu-IN": "Gujarati", "kn-IN": "Kannada", "ml-IN": "Malayalam",
  "mr-IN": "Marathi", "od-IN": "Odia", "pa-IN": "Punjabi", "ta-IN": "Tamil", "te-IN": "Telugu",
};

function settings(): { key: string; agent: string } | null {
  const { COWORK_API_KEY: key, COWORK_AGENT_ID: agent } = process.env;
  return key && agent ? { key: key.trim(), agent: agent.trim() } : null;
}

/** Without both settings the button is not shown at all. */
export const guideReady = () => settings() !== null;

async function ask<T>(method: "GET" | "POST", path: string, body?: object): Promise<T> {
  const set = settings();
  if (!set) throw new StoreError("Looking things up is not set up yet.", 503);
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: { Authorization: `Bearer ${set.key}`, "X-Panja-Origin": "managed_agents", "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  // The answer can repeat the question, so only the status is logged.
  if (!response.ok) throw new Error(`Sarvam's agent answered ${response.status}`);
  return (await response.json()) as T;
}

/** Starts looking. The task has no names, numbers or addresses in it any more. */
export async function startGuide(task: string, language: AskLanguage, address: string): Promise<{ id: string }> {
  const set = settings();
  if (!set) throw new StoreError("Looking things up is not set up yet.", 503);
  // Counted before the agent starts, so questions sent at the same moment can't slip past the limits.
  if ((await database().count(KEYS.each(hashOf(`${indiaDay(Date.now())} ${address}`)), 2 * DAY_SECONDS)) > A_DAY_EACH) {
    throw new StoreError("That's 5 questions today. Try again tomorrow.", 429);
  }
  if ((await database().count(KEYS.all(), 2 * DAY_SECONDS)) > A_DAY) {
    throw new StoreError("Nirvah has answered its 60 questions for today. Try again tomorrow.", 429);
  }
  try {
    const { id: session } = await ask<{ id: string }>("POST", "/v1/conversations", { agentId: set.agent });
    const { responseId: turn } = await ask<{ responseId: string }>("POST", "/v1/responses", {
      id: session,
      agentId: set.agent,
      stream: false,
      message: { id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text: JSON.stringify({ task, language: LANGUAGE[language] }) }] },
    });
    if (!session || !turn) throw new Error("Sarvam's agent gave no id");
    const id = randomCode(18);
    const saved: SavedGuide = { session, turn, startedAt: Date.now() };
    await database().set(KEYS.guide(id), JSON.stringify(saved), DAY_SECONDS);
    return { id };
  } catch (error) {
    if (error instanceof StoreError) throw error;
    console.error("Find out how did not start.", error instanceof Error ? error.message.slice(0, 100) : "unknown");
    throw new StoreError("Nirvah couldn't look this up. Try again in a minute.", 502);
  }
}

/** How it is going. Each visit asks Sarvam once and never waits for the agent. */
export async function readGuideView(id: string): Promise<GuideView> {
  const json = looksLikeCode(id) ? await database().get(KEYS.guide(id)) : null;
  if (!json) throw new StoreError("This answer is not here any more.", 404);
  const { session, turn, startedAt } = JSON.parse(json) as SavedGuide;
  const late = Date.now() - startedAt > GUIDE_MS;
  const path = `/v1/conversations/${encodeURIComponent(session)}/responses/${encodeURIComponent(turn)}`;
  try {
    const { status } = await ask<{ status?: unknown }>("GET", `${path}/status`);
    if (status === "in_progress") return { status: late ? "failed" : "working" };
    if (status !== "completed") return { status: "failed" };
    const reply = await ask<{ structuredOutput?: unknown; structured_output?: unknown }>("GET", path);
    const answer = readGuide(reply.structuredOutput ?? reply.structured_output);
    return answer ? { status: "ready", answer } : { status: "failed" };
  } catch (error) {
    console.error("Find out how could not be read.", error instanceof Error ? error.message.slice(0, 100) : "unknown");
    // One missed look is not the end. The next one may work.
    return { status: late ? "failed" : "working" };
  }
}
