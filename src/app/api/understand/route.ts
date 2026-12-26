import { badRequest, sarvamFailed } from "@/lib/http";
import type { Asker } from "@/lib/types";
import { understandRecap } from "@/lib/understand";
import { understandAsk } from "@/lib/understandAsk";

const MAX_LENGTH = 1000;
const RELATIONS = ["parent", "family", "friend", "other"];

function isAsker(from: unknown): from is Asker {
  const { name, relation } = (from ?? {}) as Partial<Asker>;
  return typeof name === "string" && name.trim() !== "" && name.length <= 60 && RELATIONS.includes(relation ?? "");
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const transcript = typeof body?.transcript === "string" ? body.transcript.trim() : "";
  if (!transcript) return badRequest("Tell Nirvah what they asked for first.");
  if (transcript.length > MAX_LENGTH) return badRequest("That is too long. Keep it under 1,000 characters.");

  // An ask that came through the link says who sent it.
  const from: unknown = body.from ?? null;
  if (from !== null && !isAsker(from)) return badRequest("Some details of the ask are missing.");

  try {
    return Response.json(await (from ? understandAsk(transcript, from) : understandRecap(transcript)));
  } catch (error) {
    return sarvamFailed(error);
  }
}
