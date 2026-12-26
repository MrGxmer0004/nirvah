import { badRequest, fromStore } from "@/lib/http";
import { isoTime } from "@/lib/isoTime";
import { answerAsk, type AskAnswer } from "@/lib/store";

const MAX_REPLY = 1000;

/** The user's answer to an ask, or the sentence that says what is wrong with it. */
function readAnswer(body: Record<string, unknown> | null): AskAnswer | string {
  const promisedAt = body?.promisedAt == null ? null : isoTime(body.promisedAt);
  if (promisedAt === undefined) return "That is not a time we can read.";
  const replyText = typeof body?.replyText === "string" ? body.replyText.trim() || null : null;
  if (replyText && replyText.length > MAX_REPLY) return "That is too long. Keep it under 1,000 characters.";

  switch (body?.action) {
    case "accept":
      return { action: "accept", promisedAt };
    case "change_time":
      return promisedAt ? { action: "change_time", promisedAt } : "Pick a time first.";
    case "decline":
    case "done":
      return { action: body.action, replyText };
    default:
      return "Choose what to do with this ask.";
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const answer = readAnswer(await request.json().catch(() => null));
  if (typeof answer === "string") return badRequest(answer);
  const ownerKey = request.headers.get("x-owner-key") ?? "";
  return fromStore(async () => ({ ask: await answerAsk(ownerKey, id, answer) }));
}
