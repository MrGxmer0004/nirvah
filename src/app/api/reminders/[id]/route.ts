import { badRequest, fromStore } from "@/lib/http";
import { sendAlert } from "@/lib/push";
import { readReminder } from "@/lib/readReminder";
import { changeReminder, sendOneNow, stopReminder } from "@/lib/reminderStore";

/** For a task that already has reminders. Only the phone that turned them on has the key. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const phoneKey = typeof body?.phoneKey === "string" ? body.phoneKey : "";
  switch (body?.action) {
    case "change": {
      const reminder = readReminder(body.task);
      if (typeof reminder === "string") return badRequest(reminder);
      return fromStore(async () => {
        await changeReminder(phoneKey, id, reminder);
        return { on: true };
      });
    }
    case "stop":
      return fromStore(async () => {
        await stopReminder(phoneKey, id);
        return { on: false };
      });
    case "now":
      return fromStore(async () => ({ left: await sendOneNow(phoneKey, id, sendAlert) }));
    default:
      return badRequest("Choose what to do with this reminder.");
  }
}
