import { badRequest, fromStore } from "@/lib/http";
import { createOwner } from "@/lib/store";

const MAX_NAME = 40;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  // Askers see this name, so a surname typed by habit is left out.
  const name = typeof body?.name === "string" ? body.name.trim().split(/\s+/)[0] : "";
  if (!name) return badRequest("Type your first name.");
  if (name.length > MAX_NAME) return badRequest("That name is too long.");
  return fromStore(() => createOwner(name));
}
