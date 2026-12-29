import { isoTime } from "./isoTime";
import type { Reminder } from "./reminderStore";
import { REMINDER_LINES } from "./reminderLines";
import { asksForSecret } from "./understandAsk";

const MAX_NAME = 60;
const MAX_SUMMARY = 1000;

/** The task as a phone sent it, or the sentence that says what is wrong with it. */
export function readReminder(task: unknown): Reminder | string {
  const { name, summary, promisedAt, mood, sensitive } = (task ?? {}) as Record<string, unknown>;
  const words = [name, summary].map((value) => (typeof value === "string" ? value.trim() : ""));
  const time = isoTime(promisedAt);
  if (words.includes("") || !time || words[0].length > MAX_NAME || words[1].length > MAX_SUMMARY) return "Some details of the task are missing.";
  if (sensitive !== false || asksForSecret(words[1])) return "This is about something private, so Nirvah sends no reminders for it.";
  if (mood !== "surprise" && !Object.hasOwn(REMINDER_LINES, String(mood))) return "Pick a mood from the list.";
  return { name: words[0], summary: words[1], promisedAt: time, mood: mood as Reminder["mood"] };
}
