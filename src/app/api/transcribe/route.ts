import { badRequest, sarvamFailed } from "@/lib/http";
import { namedByContent } from "@/lib/recording";
import { callSarvam, withOneRetry } from "@/lib/sarvam";
import { nameIn } from "@/lib/translate";

const MAX_BYTES = 5 * 1024 * 1024;

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return badRequest("Nothing was recorded.");
  if (file.size > MAX_BYTES) return badRequest("That recording is too long. Keep it under 25 seconds.");

  // Someone's name, for the voice to say. It is wanted in Devanagari, whatever language it comes from.
  const isName = form?.get("kind") === "name";

  // The audio is only passed on. It is never written anywhere.
  try {
    const audio = await namedByContent(file);
    const data = await withOneRetry(() => {
      const upload = new FormData();
      upload.append("file", audio);
      upload.append("model", "saaras:v4");
      upload.append("mode", isName ? "transcribe" : "codemix");
      upload.append("language_code", isName ? "hi-IN" : "unknown");
      return callSarvam<{ transcript?: string; language_code?: string | null }>("/speech-to-text", upload);
    });
    if (isName) {
      const name = (data.transcript ?? "").replace(/[^\p{L}\p{M}\s]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 40);
      return Response.json({ transcript: name && await nameIn(name, "hi-IN"), languageCode: "hi-IN" });
    }
    return Response.json({ transcript: data.transcript?.trim() ?? "", languageCode: data.language_code ?? null });
  } catch (error) {
    return sarvamFailed(error);
  }
}
