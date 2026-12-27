import { after } from "next/server";
import { checkMayCall, pretendCall, pretending, readResult, startCall } from "@/lib/caller";
import { readCallRequest } from "@/lib/calls";
import { addCall, countCall, endCall } from "@/lib/callStore";
import { badRequest, fromStore } from "@/lib/http";
import { asksForSecret } from "@/lib/understandAsk";

export const maxDuration = 30;

/** "Call now". One call for each press. */
export async function POST(request: Request) {
  const read = readCallRequest(await request.json().catch(() => null));
  if ("problems" in read) return badRequest(Object.values(read.problems)[0]);
  const call = read.request;
  if (asksForSecret(`${call.task} ${call.area} ${call.preferredTime}`)) {
    return badRequest("This is about something private, so Nirvah makes no calls for it.");
  }
  return fromStore(async () => {
    checkMayCall(call);
    if (pretending()) {
      const id = await addCall();
      after(async () => {
        const ended = readResult(await pretendCall(call, id));
        if (ended) await endCall(ended.callId, ended.status, ended.result);
      });
      return { id };
    }
    await countCall();
    const id = await addCall();
    await startCall(call, id);
    return { id };
  });
}
