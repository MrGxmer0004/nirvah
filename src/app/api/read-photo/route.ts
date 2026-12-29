import { badRequest, sarvamFailed } from "@/lib/http";
import { readPhoto } from "@/lib/readPhoto";

// Document AI can take 25 seconds to read a page.
export const maxDuration = 60;

const MAX_BYTES = 4 * 1024 * 1024; // Vercel refuses a request over 4.5 MB
const TYPES = ["image/jpeg", "image/png"];

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return badRequest("There is no photo to read.");
  if (!TYPES.includes(file.type)) return badRequest("Use a JPG or PNG photo.");
  if (file.size > MAX_BYTES) return badRequest("That photo is too big. Keep it under 4 MB.");

  // The photo is only passed on. It is never written anywhere here.
  try {
    return Response.json({ text: await readPhoto(file) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return sarvamFailed(error);
  }
}
