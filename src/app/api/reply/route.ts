import { badRequest, sarvamFailed } from "@/lib/http";
import { buildReply } from "@/lib/reply";
import { speak } from "@/lib/speak";
import type { Reply, ReplyInput } from "@/lib/types";

const RELATIONS = ["parent", "family", "friend", "other"];
const LANGUAGES = ["hi-IN", "en-IN"];

function isReplyInput(body: unknown): body is ReplyInput {
  const input = body as ReplyInput | null;
  return (
    typeof input?.askedBy?.name === "string" &&
    input.askedBy.name.trim() !== "" &&
    RELATIONS.includes(input.askedBy.relation) &&
    LANGUAGES.includes(input.language) &&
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

  let reply: Reply;
  try {
    reply = await buildReply(body);
  } catch (error) {
    return sarvamFailed(error);
  }
  // The words are useful without the voice, so a failed voice is not a failed reply.
  const audioBase64 = await speak(reply.spoken, body.language).catch((error) => {
    console.error("Voice failed.", error);
    return null;
  });
  return Response.json({ text: reply.text, audioBase64 });
}
