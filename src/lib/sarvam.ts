// The one place that talks to Sarvam over HTTP. Server only: it reads the key.

const BASE_URL = "https://api.sarvam.ai";
const TIMEOUT_MS = 30_000;

/** An error whose message is safe to show to the user. */
export class SarvamError extends Error {
  constructor(message: string, readonly canRetry = false) {
    super(message);
    this.name = "SarvamError";
  }
}

function errorForStatus(status: number): SarvamError {
  if (status === 400 || status === 422) return new SarvamError("Sarvam did not accept the request.");
  if (status === 401 || status === 403) return new SarvamError("The Sarvam key is missing or wrong.");
  if (status === 402) return new SarvamError("The Sarvam account is out of credits. Tell the team lead.");
  if (status === 429) return new SarvamError("Too many requests right now. Wait a minute, then try again.");
  return new SarvamError("Sarvam is not answering properly right now.", status >= 500);
}

/** Sends the body with POST. Without a body it is a GET, for example to ask how a job is going. */
export async function callSarvam<T>(path: string, body?: FormData | object): Promise<T> {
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
      signal: AbortSignal.timeout(TIMEOUT_MS),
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
      throw new SarvamError("Sarvam took too long to answer.");
    }
    throw new SarvamError("Could not reach Sarvam. Check the internet connection.", true);
  }
}

interface ChatResponse {
  choices?: { finish_reason?: string; message?: { content?: string | null } }[];
}

export interface ChatMessage { role: "user" | "assistant"; content: string }

/**
 * Asks sarvam-105b for JSON in the given schema. Returns the parsed, unchecked value.
 * followUp continues the chat, for example with the last answer and what to fix in it.
 */
export async function chatJson(
  system: string,
  user: string,
  name: string,
  schema: object,
  followUp: ChatMessage[] = [],
): Promise<unknown> {
  const data = await callSarvam<ChatResponse>("/v2/chat/completions", {
    model: "sarvam-105b",
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
      ...followUp,
    ],
    max_tokens: 3000,
    temperature: 0, // the same recap should give the same task
    reasoning_effort: "low",
    response_format: { type: "json_schema", json_schema: { name, strict: true, schema } },
  });
  const choice = data.choices?.[0];
  if (!choice?.message?.content || choice.finish_reason === "length") {
    throw new SarvamError("Sarvam gave an empty answer.", true);
  }
  try {
    return JSON.parse(choice.message.content);
  } catch {
    throw new SarvamError("Sarvam gave an answer we could not read.", true);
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
