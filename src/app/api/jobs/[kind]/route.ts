import { createHash, timingSafeEqual } from "node:crypto";
import { fromStore } from "@/lib/http";
import { sendAlert } from "@/lib/push";
import { runReminders } from "@/lib/reminderStore";
import type { ReminderKind } from "@/lib/reminders";

export const maxDuration = 60;

// The two daily jobs in vercel.json.
const JOBS: Record<string, ReminderKind> = { evening: "evening", "promised-day": "promised_day" };

/** Vercel sends CRON_SECRET with each job. Without one set, nobody can start a job. */
function fromVercel(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const hash = (text: string) => createHash("sha256").update(text).digest();
  return Boolean(secret) && timingSafeEqual(hash(request.headers.get("authorization") ?? ""), hash(`Bearer ${secret}`));
}

export async function GET(request: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!fromVercel(request)) return Response.json({ error: "Not allowed." }, { status: 401 });
  const job = Object.hasOwn(JOBS, kind) ? JOBS[kind] : null;
  if (!job) return Response.json({ error: "There is no such job." }, { status: 404 });
  return fromStore(() => runReminders(job, sendAlert));
}
