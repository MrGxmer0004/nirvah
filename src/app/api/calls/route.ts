import { connection } from "next/server";
import { callsReady, checkJudge, checkMayCall, needsCode, pretendCall, pretending, startCall } from "@/lib/caller";
import { isPrivate, readCallRequest } from "@/lib/calls";
import { addCall, countCall } from "@/lib/callStore";
import { addressOf, badRequest, fromStore } from "@/lib/http";
import { nameIn } from "@/lib/translate";

export const maxDuration = 30;

const NAMES_MS = 5_000;

/** Whether the button may be shown at all, and whether a call needs the passcode. */
export async function GET() {
  await connection(); // the settings of the running site, not of the build
  return fromStore(async () => ({ ready: callsReady(), pretend: pretending(), code: needsCode() }));
}

/** In Hindi script the voice says a name right. A name as typed is better than no call. */
async function forVoice(name: string): Promise<string> {
  const late = new Promise<string>((done) => setTimeout(done, NAMES_MS, name));
  return Promise.race([nameIn(name, "hi-IN").catch(() => name), late]);
}

/** "Call now". One call for each press. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const read = readCallRequest(body);
  if ("problems" in read) return badRequest(Object.values(read.problems)[0]);
  const call = read.request;
  if (isPrivate(call.task)) {
    return badRequest("Nirvah makes no calls about payments, passwords or codes.");
  }
  return fromStore(async () => {
    if (!pretending()) checkMayCall(call);
    await checkJudge(call, body, addressOf(request));
    if (pretending()) return { id: pretendCall(call) };
    await countCall();
    const [ownerName, contactName] = await Promise.all([forVoice(call.ownerName), forVoice(call.contactName)]);
    const id = await addCall();
    await startCall({ ...call, ownerName, contactName }, id);
    return { id };
  });
}
