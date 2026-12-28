import { badRequest, fromStore } from "@/lib/http";
import { sendAlert } from "@/lib/push";
import { sendOnTime } from "@/lib/reminderStore";
import { isOurs, type Timer } from "@/lib/timer";

/** QStash calls this at the promised time. If it fails, QStash tries again. */
export async function POST(request: Request) {
  const body = await request.text();
  if (!isOurs(body, request.headers.get("x-nirvah-signature"))) return Response.json({ error: "Not allowed." }, { status: 401 });
  const { phone, id, at } = JSON.parse(body) as Partial<Timer>;
  if (!phone || !id || !at) return badRequest("Some details of the timer are missing.");
  return fromStore(async () => ({ sent: await sendOnTime(phone, id, at, sendAlert) }));
}
