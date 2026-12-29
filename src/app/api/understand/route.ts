import { badRequest, fromStore, sarvamFailed } from "@/lib/http";
import { nameOfOwner } from "@/lib/store";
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

  if (from) {
    // Without the user's name a message could be written to the user, so no name means no answer.
    const ownerKey = request.headers.get("x-owner-key") ?? "";
    return fromStore(async () => understandAsk(transcript, from, await nameOfOwner(ownerKey)));
  }

  // The user's own answer, when their words did not say who asked.
  const askedBy = typeof body.askedBy === "string" ? body.askedBy.trim().slice(0, 60) : "";
  try {
    return Response.json(await understandRecap(transcript, askedBy));
  } catch (error) {
    return sarvamFailed(error);
  }
}
