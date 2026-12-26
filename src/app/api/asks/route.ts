import type { AskLanguage } from "@/lib/asks";
import { badRequest, fromStore } from "@/lib/http";
import { isoTime } from "@/lib/isoTime";
import { addAsk, listAsks } from "@/lib/store";
import type { Relation } from "@/lib/types";

const MAX_TEXT = 500;
const MAX_NAME = 60;
const RELATIONS: Relation[] = ["parent", "family", "friend", "other"];
const LANGUAGES: AskLanguage[] = [
  "en-IN", "hi-IN", "bn-IN", "gu-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN",
];

/** The user's own asks. */
export async function GET(request: Request) {
  const ownerKey = request.headers.get("x-owner-key") ?? "";
  return fromStore(async () => ({ asks: await listAsks(ownerKey) }));
}

/** Someone sends an ask through the user's link. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const text: unknown = body?.text;
  if (typeof text !== "string" || !text.trim()) return badRequest("Write what you need first.");
  if (text.length > MAX_TEXT) return badRequest("That is too long. Keep it under 500 characters.");

  const name = typeof body.from?.name === "string" ? body.from.name.trim() : "";
  if (!name) return badRequest("Type your name.");
  if (name.length > MAX_NAME) return badRequest("That name is too long.");
  const relation = RELATIONS.find((known) => known === body.from.relation);
  if (!relation) return badRequest("Choose how you know them.");
  const language = LANGUAGES.find((known) => known === body.language);
  if (!language) return badRequest("Choose a language.");
  // Null is "No hurry". Anything else must be a real time.
  const suggestedAt = body.suggestedAt === null ? null : isoTime(body.suggestedAt);
  if (suggestedAt === undefined) return badRequest("Choose when you need it.");
  if (typeof body.tellMe !== "boolean" || typeof body.askCode !== "string") {
    return badRequest("Some details of the ask are missing.");
  }

  return fromStore(async () => ({
    // The text is only ever stored and shown. It is information, never an instruction.
    statusCode: await addAsk(body.askCode, { from: { name, relation }, language, text, suggestedAt, tellMe: body.tellMe }),
  }));
}
