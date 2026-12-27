import { badRequest, sarvamFailed } from "@/lib/http";
import { LANGUAGE_NAMES, type AskLanguage } from "@/lib/asks";
import { buildReplyIn, type AskerReply } from "@/lib/reply";
import { speak } from "@/lib/speak";
import type { ReplyInput } from "@/lib/types";

const RELATIONS = ["parent", "family", "friend", "other"];

type ReplyRequest = Omit<ReplyInput, "language"> & { language: AskLanguage };

function isReplyInput(body: unknown): body is ReplyRequest {
  const input = body as ReplyRequest | null;
  return (
    typeof input?.askedBy?.name === "string" &&
    input.askedBy.name.trim() !== "" &&
    RELATIONS.includes(input.askedBy.relation) &&
    Object.hasOwn(LANGUAGE_NAMES, input.language) &&
    Array.isArray(input.confirmedFacts) &&
    input.confirmedFacts.length <= 10 &&
    input.confirmedFacts.every((fact) => typeof fact === "string" && fact.length <= 2000)
  );
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (!isReplyInput(body)) return badRequest("Some details for the reply are missing.");
  if (!body.confirmedFacts.some((fact) => fact.startsWith("Confirmed:"))) {
    return badRequest("Nothing is confirmed yet, so there is nothing to tell.");
  }

  let reply: AskerReply;
  try {
    reply = await buildReplyIn(body, body.language);
  } catch (error) {
    return sarvamFailed(error);
  }
  // The words are useful without the voice, so a failed voice is not a failed reply.
  const audioBase64 = await speak(reply.spoken, body.language).catch((error) => {
    console.error("Voice failed.", error);
    return null;
  });
  return Response.json({ text: reply.text, spoken: reply.spoken, original: reply.original, translated: reply.translated, audioBase64 });
}
