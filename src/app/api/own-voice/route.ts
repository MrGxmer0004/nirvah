import { addressOf, badRequest, fromStore } from "@/lib/http";
import { isSignedReply, newSentence, ownVoice } from "@/lib/ownVoice";

export const maxDuration = 60;

const MAX_BYTES = 2 * 1024 * 1024; // 15 seconds take less than 1.5 MB

/** A random sentence to read aloud. "?in=hi" asks for one in Hindi. */
export async function GET(request: Request) {
  const language = new URL(request.url).searchParams.get("in") === "hi" ? "hi-IN" : "en-IN";
  return fromStore(() => newSentence(language, addressOf(request)));
}

/** The user has read the sentence aloud. The voice says one reply that Nirvah wrote, and nothing else. */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const file = form?.get("voice");
  const code = form?.get("code");
  const reply = await Promise.resolve(String(form?.get("reply"))).then(JSON.parse).catch(() => null) as unknown;
  if (!(file instanceof File) || typeof code !== "string" || !isSignedReply(reply)) return badRequest("Nothing was recorded.");
  if (form?.get("agreed") !== "yes") return badRequest("Tick this first.");
  if (file.size > MAX_BYTES) return badRequest("Read only the sentence, all of it. Then tap to stop.");
  return fromStore(async () => {
    const wav = new Uint8Array(await file.arrayBuffer());
    return { audioBase64: await ownVoice({ code, wav, reply }, addressOf(request)) };
  });
}
