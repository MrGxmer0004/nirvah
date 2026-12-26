// Reads SARVAM_API_KEY, so only server routes and test scripts may import this.
import type { Asker, DraftStep, Relation, Understood } from "./types";
import { UNDERSTAND_SCHEMA, UNDERSTAND_SYSTEM_PROMPT } from "./understandPrompt";

const URL = "https://api.sarvam.ai/v2/chat/completions";
const TIMEOUT_MS = 30_000;
const RATE_LIMIT_WAIT_MS = 60_000;
const MAX_STEPS = 3;
const RELATIONS: Relation[] = ["parent", "family", "friend", "other"];

export type UnderstandErrorCode =
  | "key" | "credits" | "rate_limit" | "bad_request" | "timeout" | "network" | "server" | "bad_answer";

/** `message` is safe to show to a person. `detail` is for the developer. */
export class UnderstandError extends Error {
  constructor(public code: UnderstandErrorCode, message: string, public detail = "") {
    super(message);
    this.name = "UnderstandError";
  }
}

// Set once if the API refuses json_schema. Later calls go straight to the fallback.
let useToolFallback = false;

type Message = { role: "system" | "user" | "assistant"; content: string };

/** Never makes more than two calls to Sarvam: the first one and one retry. */
export async function understandRecap(transcript: string): Promise<Understood> {
  const recap = transcript.trim();
  if (!recap) throw new UnderstandError("bad_request", "Please say or type what you were asked to do.");
  const key = process.env.SARVAM_API_KEY;
  if (!key) {
    throw new UnderstandError("key", "The Sarvam key is missing. Check .env.local and restart.");
  }

  const messages: Message[] = [
    { role: "system", content: UNDERSTAND_SYSTEM_PROMPT },
    { role: "user", content: `Recap:\n${recap}` },
  ];

  for (let attempt = 1; ; attempt++) {
    const lastTry = attempt === 2;
    const viaTool = useToolFallback;
    let raw: string;
    try {
      raw = await callSarvam(key, messages, viaTool);
    } catch (e) {
      const err = e as UnderstandError;
      if (lastTry) throw err;
      if (err.code === "bad_request" && !viaTool && /response_format|json_schema|schema|strict/i.test(err.detail)) {
        console.warn("[understand] Sarvam refused json_schema, using the forced tool instead:", err.detail);
        useToolFallback = true;
        continue;
      }
      if (err.code === "rate_limit") {
        await new Promise((done) => setTimeout(done, RATE_LIMIT_WAIT_MS));
        continue;
      }
      if (err.code === "bad_answer" || err.code === "server" || err.code === "network") continue;
      throw err; // key, credits, timeout and other 400s: trying again won't help
    }

    const { value, problems } = check(raw, recap);
    if (value && (problems.length === 0 || lastTry)) return value;
    if (lastTry) {
      throw new UnderstandError("bad_answer", "That didn't work. Try again.", problems.join(" "));
    }
    messages.push(
      { role: "assistant", content: raw },
      { role: "user", content: `Fix these problems and return the full JSON again: ${problems.join(" ")}` },
    );
  }
}

async function callSarvam(key: string, messages: Message[], viaTool: boolean): Promise<string> {
  const format = viaTool
    ? {
        tools: [{
          type: "function",
          function: { name: "understood", description: "Return the understood recap.", parameters: UNDERSTAND_SCHEMA },
        }],
        tool_choice: { type: "function", function: { name: "understood" } },
      }
    : {
        response_format: {
          type: "json_schema",
          json_schema: { name: "understood", strict: true, schema: UNDERSTAND_SCHEMA },
        },
      };

  let status: number;
  let body: string;
  try {
    const res = await fetch(URL, {
      method: "POST",
      headers: { "api-subscription-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "sarvam-105b",
        messages,
        max_tokens: 3000,
        reasoning_effort: "low",
        ...format,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    status = res.status;
    body = await res.text();
  } catch (e) {
    if ((e as Error).name === "TimeoutError") {
      throw new UnderstandError("timeout", "Sarvam took too long to answer. Try again.");
    }
    throw new UnderstandError("network", "Couldn't reach Sarvam. Check the internet and try again.", String(e));
  }

  const detail = `HTTP ${status}: ${body.slice(0, 500)}`;
  if (status === 401 || status === 403) {
    throw new UnderstandError("key", "The Sarvam key is missing or wrong. Check .env.local and restart.", detail);
  }
  if (status === 402) throw new UnderstandError("credits", "The Sarvam account is out of credits. Tell the team lead.", detail);
  if (status === 429) throw new UnderstandError("rate_limit", "Too many requests right now. Wait a minute and try again.", detail);
  if (status >= 500) throw new UnderstandError("server", "Sarvam had a problem. Try again.", detail);
  if (status !== 200) throw new UnderstandError("bad_request", "That didn't work. Try again.", detail);

  let choice: any;
  try {
    choice = JSON.parse(body).choices?.[0];
  } catch {
    throw new UnderstandError("bad_answer", "That didn't work. Try again.", "The response was not JSON.");
  }
  const content = viaTool
    ? choice?.message?.tool_calls?.[0]?.function?.arguments ?? choice?.message?.content
    : choice?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new UnderstandError("bad_answer", "That didn't work. Try again.", `Empty answer, finish_reason: ${choice?.finish_reason}`);
  }
  return content;
}

const noTask = (): Understood => ({
  hasRequest: false, askedBy: null, summary: "", dueSpoken: null, blocker: null, steps: [],
});

/**
 * Checks the answer against the Understood type and section 22.7.
 * No value: unusable. A value with problems: worth one retry, then usable as it is.
 */
function check(raw: string, recap: string): { value: Understood | null; problems: string[] } {
  const bad = (problem: string) => ({ value: null, problems: [problem] });

  let a: any;
  try {
    a = JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return bad("The answer was not valid JSON.");
  }
  if (!a || typeof a !== "object" || typeof a.hasRequest !== "boolean") return bad("hasRequest must be true or false.");
  if (!a.hasRequest) return { value: noTask(), problems: [] };

  // No asker, no task.
  const name = text(a.askedBy?.name);
  if (!name) {
    return { value: noTask(), problems: ["hasRequest is true but askedBy has no name. Name who asked, or set hasRequest to false."] };
  }
  if (!RELATIONS.includes(a.askedBy.relation)) return bad("relation must be parent, family, friend or other.");
  const askedBy: Asker = { name, relation: a.askedBy.relation };

  const summary = text(a.summary);
  if (!summary) return bad("summary must not be empty when hasRequest is true.");
  if (!Array.isArray(a.steps)) return bad("steps must be a list.");

  const steps: DraftStep[] = [];
  for (const s of a.steps.slice(0, MAX_STEPS)) {
    const to = text(s?.to);
    const message = text(s?.text);
    if (!to || !message || (s.purpose !== "main" && s.purpose !== "clear_blocker")) {
      return bad('Every step needs a purpose ("main" or "clear_blocker"), to and text.');
    }
    steps.push({ purpose: s.purpose, to, text: message });
  }

  const problems: string[] = [];
  let dueSpoken = text(a.dueSpoken);
  if (dueSpoken && !` ${plain(recap)} `.includes(` ${plain(dueSpoken)} `)) {
    problems.push("dueSpoken must copy the date words exactly as they appear in the recap, or be null.");
    dueSpoken = null; // a missing date is safer than one nobody said
  }
  if (steps.some((s) => showsUserGender(s.text))) {
    problems.push('A message shows the user\'s gender. Reword it without forms such as "karunga" or "karungi".');
  }

  return { value: { hasRequest: true, askedBy, summary, dueSpoken, blocker: text(a.blocker), steps }, problems };
}

/** Trimmed text, or null for anything empty or the word "null". */
function text(v: unknown): string | null {
  const t = typeof v === "string" ? v.trim() : "";
  return t && t.toLowerCase() !== "null" ? t : null;
}

/** Lower case, with punctuation as spaces. \p{M} keeps Hindi vowel signs. */
function plain(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
}

/** First-person verbs only: "karunga", "aa raha hoon", "sakti hoon", "करूंगी". */
function showsUserGender(s: string): boolean {
  return /\b\w+(?:oo|u)ng[ai]\b|\b(?:rah|sakt|chaht|kart)[ai] h(?:oon|un|u)\b/i.test(s)
    || /[ूुऊउ][ंँ]ग[ाी]|(?:रह|सकत|चाहत|करत)[ाी] ह[ूु][ंँ]/u.test(s);
}
