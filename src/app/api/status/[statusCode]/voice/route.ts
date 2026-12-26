import { fromStore } from "@/lib/http";
import { speak } from "@/lib/speak";
import { replyVoice } from "@/lib/store";

/** Speaks the reply saved for a done ask. Nothing in the request is read except the code in its address. */
export async function POST(_request: Request, { params }: { params: Promise<{ statusCode: string }> }) {
  const { statusCode } = await params;
  return fromStore(async () => ({ audioBase64: await replyVoice(statusCode, speak) }));
}
