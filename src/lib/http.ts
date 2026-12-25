import { SarvamError } from "./sarvam";

export function badRequest(error: string): Response {
  return Response.json({ error }, { status: 400 });
}

/** Turns any failure into a sentence a person can read. */
export function sarvamFailed(error: unknown): Response {
  if (!(error instanceof SarvamError)) console.error(error);
  const message = error instanceof SarvamError ? error.message : "Something went wrong on our side.";
  return Response.json({ error: message }, { status: 502 });
}
