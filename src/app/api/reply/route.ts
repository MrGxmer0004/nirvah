import { badRequest, sarvamFailed } from "@/lib/http";
import { LANGUAGE_NAMES, type AskLanguage } from "@/lib/asks";
import { buildReplyIn, sayNames, type AskerReply } from "@/lib/reply";
import { signReply } from "@/lib/ownVoice";
import { speak, voiceLanguage } from "@/lib/speak";
import type { ReplyInput } from "@/lib/types";

const RELATIONS = ["parent", "family", "friend", "other"];

const NAME = /^[\p{Script=Devanagari}\s]{1,40}$/u;

/** names: how the voice should say someone, in Devanagari. Only the voice uses it. */
type ReplyRequest = Omit<ReplyInput, "language"> & { language: AskLanguage; names?: Record<string, string> };

function areNames(names: unknown): boolean {
  if (names === undefined) return true;
  if (typeof names !== "object" || names === null) return false;
  const entries = Object.entries(names);
  return entries.length <= 10 && entries.every(([name, said]) => name.length <= 200 && typeof said === "string" && NAME.test(said));
}

function isReplyInput(body: unknown): body is ReplyRequest {
  const input = body as ReplyRequest | null;
  return (
    typeof input?.askedBy?.name === "string" &&
    input.askedBy.name.trim() !== "" &&
    RELATIONS.includes(input.askedBy.relation) &&
    Object.hasOwn(LANGUAGE_NAMES, input.language) &&
    Array.isArray(input.confirmedFacts) &&
    input.confirmedFacts.length <= 10 &&
    input.confirmedFacts.every((fact) => typeof fact === "string" && fact.length <= 2000) &&
    areNames(input.names)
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
  // A reply that could not be translated is still in English.
  const language = reply.translated ? body.language : "en-IN";
  const aloud = await sayNames(reply.spoken, body.askedBy.name, body.names ?? {}, language);
  // Their page shows the Hindi reply in the letters that are spoken. In other languages it keeps the name as it was.
  const spoken = language === "hi-IN" ? aloud : reply.spoken;
  // The words are useful without the voice, so a failed voice is not a failed reply.
  const audioBase64 = await speak(aloud, body.language).catch((error) => {
    console.error("Voice failed.", error);
    return null;
  });
  // Proof that these words are ours, so that a copied voice can say them and nothing else.
  const signed = signReply(aloud, voiceLanguage(aloud, body.language), [body.askedBy.name, ...Object.values(body.names ?? {})]);
  return Response.json({ signed, text: reply.text, spoken, original: reply.original, translated: reply.translated, audioBase64 });
}
