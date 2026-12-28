import { createHash, timingSafeEqual } from "node:crypto";
import { readResult, webhookSecret } from "@/lib/caller";
import { endCall } from "@/lib/callStore";
import { fromStore } from "@/lib/http";

function fromSarvam(given: string): boolean {
  const secret = webhookSecret();
  const hash = (text: string) => createHash("sha256").update(text).digest();
  return secret !== null && timingSafeEqual(hash(given), hash(secret));
}

/** Sarvam sends the result of a call here. The transcript in it is never read, saved or logged. */
export async function POST(request: Request, { params }: { params: Promise<{ secret: string }> }) {
  const { secret } = await params;
  if (!fromSarvam(secret)) return Response.json({ error: "Not found." }, { status: 404 });
  const ended = readResult(await request.json().catch(() => null));
  return fromStore(async () => {
    if (ended) await endCall(ended.callId, ended.status, ended.result);
    return { ok: true };
  });
}
