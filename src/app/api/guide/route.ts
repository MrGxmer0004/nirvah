import { connection } from "next/server";
import { LANGUAGE_NAMES, type AskLanguage } from "@/lib/asks";
import { MAX_GUIDE_TASK, isSecret, withoutPeople } from "@/lib/guide";
import { guideReady, startGuide } from "@/lib/guideAgent";
import { addressOf, badRequest, fromStore } from "@/lib/http";

export const maxDuration = 30;

/** Whether the button may be shown at all. */
export async function GET() {
  await connection(); // the settings of the running site, not of the build
  return fromStore(async () => ({ ready: guideReady() }));
}

/** "Find out how". One question for each press. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const task = typeof body?.task === "string" ? body.task.trim() : "";
  if (!task || task.length > MAX_GUIDE_TASK) return badRequest("Some details of the task are missing.");
  if (isSecret(task)) return badRequest("Nirvah looks up nothing about passwords or codes.");
  if (!Object.hasOwn(LANGUAGE_NAMES, body.language)) return badRequest("Some details of the task are missing.");
  const names: string[] = Array.isArray(body.names) ? body.names.filter((name: unknown) => typeof name === "string").slice(0, 10) : [];
  const clean = withoutPeople(task, names);
  if (!clean) return badRequest("Some details of the task are missing.");
  return fromStore(() => startGuide(clean, body.language as AskLanguage, addressOf(request)));
}
