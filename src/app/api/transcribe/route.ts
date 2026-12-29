import { dictate, type DictateMode } from "@/lib/dictate";
import { badRequest, sarvamFailed } from "@/lib/http";
import { namedByContent } from "@/lib/recording";
import { callSarvam, withOneRetry } from "@/lib/sarvam";
import { nameIn } from "@/lib/translate";

const MAX_BYTES = 5 * 1024 * 1024;
export const maxDuration = 60; // Dictate for 10 seconds, then Saaras twice at most
const SAARAS_TIMEOUT_MS = 20_000;

/** What Dictate cleans up, and in which letters. Everything else goes to Saaras. */
const DICTATED: Record<string, DictateMode> = {
  recap: "codemix",
  message: "translit", // like the messages Nirvah writes
};

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return badRequest("Nothing was recorded.");
  if (file.size > MAX_BYTES) return badRequest("That recording is too long. Keep it under 25 seconds.");

  // Someone's name, for the voice to say. It is wanted in Devanagari, whatever language it comes from.
  const kind = String(form?.get("kind") ?? "");
  const isName = kind === "name";
  const mode = Object.hasOwn(DICTATED, kind) ? DICTATED[kind] : null;

  // The audio is only passed on. It is never written anywhere.
  try {
    const audio = await namedByContent(file);
    // Only the name of the product is logged, never the words.
    const clean = mode && await dictate(audio, mode).catch(() => null);
    if (clean?.text) {
      console.info("Heard by Dictate.");
      return Response.json({ transcript: clean.text, languageCode: clean.languageCode });
    }
    const data = await withOneRetry(() => {
      const upload = new FormData();
      upload.append("file", audio);
      upload.append("model", "saaras:v4");
      upload.append("mode", isName ? "transcribe" : mode ?? "codemix");
      upload.append("language_code", isName ? "hi-IN" : "unknown");
      return callSarvam<{ transcript?: string; language_code?: string | null }>("/speech-to-text", upload, SAARAS_TIMEOUT_MS);
    });
    console.info("Heard by Saaras.");
    if (isName) {
      const name = (data.transcript ?? "").replace(/[^\p{L}\p{M}\s]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 40);
      return Response.json({ transcript: name && await nameIn(name, "hi-IN"), languageCode: "hi-IN" });
    }
    return Response.json({ transcript: data.transcript?.trim() ?? "", languageCode: data.language_code ?? null });
  } catch (error) {
    return sarvamFailed(error);
  }
}
