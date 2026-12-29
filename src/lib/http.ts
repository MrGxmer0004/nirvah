import { SarvamError } from "./sarvam";
import { StoreError } from "./store";

export function badRequest(error: string): Response {
  return Response.json({ error }, { status: 400 });
}

/** Where a request came from. Vercel sets both of these itself. On a laptop there is neither. */
export const addressOf = ({ headers }: Request): string =>
  headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";

/** Turns any failure into a sentence a person can read. */
export function sarvamFailed(error: unknown): Response {
  if (!(error instanceof SarvamError)) console.error(error);
  const message = error instanceof SarvamError ? error.message : "Something went wrong on our side.";
  return Response.json({ error: message }, { status: 502 });
}

/** Answers with what the store returns, or with a sentence a person can read. Nothing here may be cached. */
export async function fromStore(work: () => Promise<object>): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  try {
    return Response.json(await work(), { headers });
  } catch (error) {
    if (error instanceof StoreError) return Response.json({ error: error.message }, { status: error.status, headers });
    if (error instanceof SarvamError) return sarvamFailed(error);
    // The client's own message repeats the whole command, with the ask in it.
    const detail = error instanceof Error ? `${error.name}: ${error.message.split(", command was")[0].slice(0, 200)}` : "unknown";
    console.error(`Storage failed. ${detail}`);
    return Response.json({ error: "Something went wrong on our side. Try again." }, { status: 502, headers });
  }
}
