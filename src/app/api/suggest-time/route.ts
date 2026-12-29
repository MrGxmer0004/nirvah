import { badRequest, sarvamFailed } from "@/lib/http";
import { suggestTime } from "@/lib/suggestTime";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (typeof body?.summary !== "string" || !body.summary.trim() || body.summary.length > 1000) {
    return badRequest("There is no task to find a time for.");
  }
  const dueSpoken = typeof body.dueSpoken === "string" ? body.dueSpoken.slice(0, 200) : null;
  try {
    return Response.json(await suggestTime(body.summary, dueSpoken, Date.now()));
  } catch (error) {
    return sarvamFailed(error);
  }
}
