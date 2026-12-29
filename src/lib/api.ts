// Calls from the screens to our own routes. Never to Sarvam directly.

/** A sentence a person can read, with the status behind it. */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

/** Sends JSON or a form and returns the answer. */
export function post<T>(path: string, body: FormData | object, ownerKey?: string): Promise<T> {
  const isForm = body instanceof FormData;
  return send<T>(path, {
    method: "POST",
    headers: { ...(isForm ? {} : { "Content-Type": "application/json" }), ...ownerHeader(ownerKey) },
    body: isForm ? body : JSON.stringify(body),
  });
}

export function get<T>(path: string, ownerKey?: string): Promise<T> {
  return send<T>(path, { headers: ownerHeader(ownerKey) });
}

function ownerHeader(ownerKey?: string): Record<string, string> {
  return ownerKey ? { "x-owner-key": ownerKey } : {};
}

async function send<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new Error("The app could not be reached.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    throw new ApiError(typeof data?.error === "string" ? data.error : "", response.status);
  }
  return data as T;
}

export function problemText(error: unknown): string {
  const detail = error instanceof Error ? error.message : "";
  return `That didn't work. Try again.${detail ? ` ${detail}` : ""}`;
}
