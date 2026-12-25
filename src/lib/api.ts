// Calls from the screens to our own routes. Never to Sarvam directly.

/** Sends JSON or a form and returns the answer, or throws a sentence a person can read. */
export async function post<T>(path: string, body: FormData | object): Promise<T> {
  const isForm = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: isForm ? undefined : { "Content-Type": "application/json" },
      body: isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new Error("The app could not be reached.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) throw new Error(data?.error ?? "");
  return data as T;
}

export function problemText(error: unknown): string {
  const detail = error instanceof Error ? error.message : "";
  return `That didn't work. Try again.${detail ? ` ${detail}` : ""}`;
}
