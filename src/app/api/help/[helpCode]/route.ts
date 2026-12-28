import { MAX_HELP_NOTE } from "@/lib/help";
import { answerHelp, readHelpPage } from "@/lib/helpStore";
import { badRequest, fromStore } from "@/lib/http";

type Context = { params: Promise<{ helpCode: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { helpCode } = await params;
  return fromStore(() => readHelpPage(helpCode));
}

/** The helper says yes or no. */
export async function POST(request: Request, { params }: Context) {
  const { helpCode } = await params;
  const body = await request.json().catch(() => null);
  const answer: unknown = body?.answer;
  if (answer !== "yes" && answer !== "no") return badRequest("Choose yes or no.");
  const note: unknown = body.note ?? "";
  if (typeof note !== "string") return badRequest("Some details of the answer are missing.");
  if (note.trim().length > MAX_HELP_NOTE) return badRequest("That is too long. Keep it under 200 characters.");
  return fromStore(() => answerHelp(helpCode, answer, note.trim()));
}
