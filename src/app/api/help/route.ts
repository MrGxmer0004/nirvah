import { MAX_HELP_OWNER, MAX_HELP_TEXT } from "@/lib/help";
import { createHelp } from "@/lib/helpStore";
import { badRequest, fromStore } from "@/lib/http";

/** The user sends an approved message and gets a link a helper can answer. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const owner = typeof body?.owner === "string" ? body.owner.trim() : "";
  if (!owner) return badRequest("Type your first name.");
  if (owner.length > MAX_HELP_OWNER) return badRequest("That name is too long.");
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) return badRequest("Write the message first.");
  if (text.length > MAX_HELP_TEXT) return badRequest("That is too long. Keep it under 500 characters.");

  // Vercel sets both of these itself. On a laptop there is neither.
  const address = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  return fromStore(() => createHelp(owner, text, address));
}
