import { badRequest, sarvamFailed } from "@/lib/http";
import { understandRecap } from "@/lib/understand";

const MAX_LENGTH = 1000;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const transcript = typeof body?.transcript === "string" ? body.transcript.trim() : "";
  if (!transcript) return badRequest("Tell Nirvah what they asked for first.");
  if (transcript.length > MAX_LENGTH) return badRequest("That is too long. Keep it under 1,000 characters.");

  try {
    return Response.json(await understandRecap(transcript));
  } catch (error) {
    return sarvamFailed(error);
  }
}
