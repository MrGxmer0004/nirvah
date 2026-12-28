// The one place that talks to Sarvam over HTTP. Server only: it reads the key.

const BASE_URL = "https://api.sarvam.ai";
const TIMEOUT_MS = 30_000;

const MAIN_MODEL = "sarvam-105b";
/** Answers when 105B is slow or down. From Sarvam's Token Factory: https://docs.sarvam.ai/api/token-factory */
const BACKUP_MODEL = "glm5.3-flash";
const MAIN_TIMEOUT_MS = 12_000;
const BACKUP_TIMEOUT_MS = 15_000;
/** After 105B failed, the backup is asked first for this long, so nobody waits for the same failure twice. */
const REST_MS = 30_000;

/** An error whose message is safe to show to the user. */
export class SarvamError extends Error {
  /** otherModel: another model may still answer. Not so for a wrong key, no credits or a bad request. */
  constructor(message: string, readonly canRetry = false, readonly otherModel = canRetry) {
    super(message);
    this.name = "SarvamError";
  }
}

function errorForStatus(status: number): SarvamError {
  if (status === 400 || status === 422) return new SarvamError("Sarvam did not accept the request.");
  if (status === 401 || status === 403) return new SarvamError("The Sarvam key is missing or wrong.");
  if (status === 402) return new SarvamError("The Sarvam account is out of credits. Tell the team lead.");
  if (status === 429) return new SarvamError("Too many requests right now. Wait a minute, then try again.", false, true);
  return new SarvamError("Sarvam is not answering properly right now.", status >= 500, true);
}

/** Sends the body with POST. Without a body it is a GET, for example to ask how a job is going. */
export async function callSarvam<T>(path: string, body?: FormData | object, timeoutMs = TIMEOUT_MS): Promise<T> {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new SarvamError("The Sarvam key is missing. Check .env.local and restart the server.");

  const isForm = body instanceof FormData;
  try {
    const response = await fetch(BASE_URL + path, {
      method: body ? "POST" : "GET",
      headers: {
        "api-subscription-key": key,
        ...(isForm || !body ? {} : { "Content-Type": "application/json" }),
      },
      body: isForm || !body ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 500);
      console.error(`Sarvam ${path} returned ${response.status}: ${detail}`);
      throw errorForStatus(response.status);
    }
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof SarvamError) throw error;
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new SarvamError("Sarvam took too long to answer.", false, true);
    }
    throw new SarvamError("Could not reach Sarvam. Check the internet connection.", true);
  }
}

interface ChatResponse {
  choices?: { finish_reason?: string; message?: { content?: string | null } }[];
}

export interface ChatMessage { role: "user" | "assistant"; content: string }

async function askModel(model: string, messages: object[], name: string, schema: object, timeoutMs: number): Promise<unknown> {
  const data = await callSarvam<ChatResponse>("/v2/chat/completions", {
    model,
    messages,
    max_tokens: 3000, // the model's own reasoning counts too
    temperature: 0, // the same recap should give the same task
    reasoning_effort: "low",
    response_format: { type: "json_schema", json_schema: { name, strict: true, schema } },
  }, timeoutMs);
  const choice = data.choices?.[0];
  if (!choice?.message?.content || choice.finish_reason === "length") {
    throw new SarvamError("Sarvam gave an empty answer.", true);
  }
  try {
    const answer: unknown = JSON.parse(choice.message.content.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
    console.info(`Answered by ${model}.`);
    return answer;
  } catch {
    throw new SarvamError("Sarvam gave an answer we could not read.", true);
  }
}

let backupFirstUntil = 0;

/**
 * Asks sarvam-105b for JSON in the given schema, and the backup model once if 105B can't answer.
 * Returns the parsed, unchecked value, so every check on it is the same for both models.
 * followUp continues the chat, for example with the last answer and what to fix in it.
 *
 * CHAT_MODEL is only for tests: it asks that one model and has no backup.
 */
export async function chatJson(
  system: string,
  user: string,
  name: string,
  schema: object,
  followUp: ChatMessage[] = [],
): Promise<unknown> {
  const messages = [{ role: "system", content: system }, { role: "user", content: user }, ...followUp];
  const only = process.env.CHAT_MODEL;
  if (only) return askModel(only, messages, name, schema, TIMEOUT_MS);

  if (Date.now() >= backupFirstUntil) {
    try {
      return await askModel(MAIN_MODEL, messages, name, schema, MAIN_TIMEOUT_MS);
    } catch (error) {
      if (!(error instanceof SarvamError) || !error.otherModel) throw error;
      console.warn(`${MAIN_MODEL} failed, asking ${BACKUP_MODEL}: ${error.message}`);
      backupFirstUntil = Date.now() + REST_MS;
    }
  }
  try {
    return await askModel(BACKUP_MODEL, messages, name, schema, BACKUP_TIMEOUT_MS);
  } catch (error) {
    backupFirstUntil = 0;
    if (!(error instanceof SarvamError) || !error.otherModel) throw error;
    // Both had their turn. Without canRetry, the callers don't start all over again.
    throw new SarvamError("Sarvam is not answering properly right now. Try again in a minute.");
  }
}

/** Runs once more if the first failure is one that a second try can fix. */
export async function withOneRetry<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof SarvamError && error.canRetry) return run();
    throw error;
  }
}
