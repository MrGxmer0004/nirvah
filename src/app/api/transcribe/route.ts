import { badRequest, sarvamFailed } from "@/lib/http";
import { callSarvam, withOneRetry } from "@/lib/sarvam";

const MAX_BYTES = 5 * 1024 * 1024;

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return badRequest("Nothing was recorded.");
  if (file.size > MAX_BYTES) return badRequest("That recording is too long. Keep it under 25 seconds.");

  // The audio is only passed on. It is never written anywhere.
  try {
    const data = await withOneRetry(() => {
      const upload = new FormData();
      upload.append("file", file, file.name || "recap.webm");
      upload.append("model", "saaras:v4");
      upload.append("mode", "codemix");
      upload.append("language_code", "unknown");
      return callSarvam<{ transcript?: string; language_code?: string | null }>("/speech-to-text", upload);
    });
    return Response.json({ transcript: data.transcript?.trim() ?? "", languageCode: data.language_code ?? null });
  } catch (error) {
    return sarvamFailed(error);
  }
}
