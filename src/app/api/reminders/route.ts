import { badRequest, fromStore } from "@/lib/http";
import { readPushAddress } from "@/lib/push";
import { readReminder } from "@/lib/readReminder";
import { turnOnReminder } from "@/lib/reminderStore";

/** "Remind me", for one task on one phone. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const { phoneKey, id } = body ?? {};
  const address = readPushAddress(body?.address);
  if (!address) return badRequest("This browser's alerts are not supported.");
  if (typeof phoneKey !== "string" || typeof id !== "string" || !/^[\w-]{1,64}$/.test(id)) return badRequest("Some details of the task are missing.");
  const reminder = readReminder(body.task);
  if (typeof reminder === "string") return badRequest(reminder);
  return fromStore(async () => {
    await turnOnReminder(phoneKey, address, id, reminder);
    return { on: true };
  });
}
