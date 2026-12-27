import { GROUP_LINES, REMINDER_LINES } from "./reminderLines";

// Only the words and the rules. Nothing here sends or saves anything.

export type Mood = "soft" | "funny" | "dramatic" | "proud";
export type ReminderKind = "evening" | "promised_day";

export interface ReminderTask {
  id: string;
  name: string;               // who asked
  summary: string;            // what they asked for
  promisedAt: string | null;  // ISO
  mood: Mood | "surprise";
  sentCount: number;          // evening alerts since the task last changed
  dayAlertFor: string | null; // the promised time its last promised-day alert was about
  sensitive: boolean;
  done: boolean;              // finished, but the person who asked has not been told
  closed: boolean;
}

const MAX_EVENINGS = 2; // then silence in the evening, until the task changes
const MAX_BODY = 120;
const MAX_NAME = 24;
const INDIA_MS = 5.5 * 60 * 60 * 1000; // no summer time
const MOODS = Object.keys(REMINDER_LINES) as Mood[];

/** "2026-12-27" for a moment in India. The server's own clock runs on UTC. */
function indiaDay(date: Date): string {
  return new Date(date.getTime() + INDIA_MS).toISOString().slice(0, 10);
}

function dayOf(iso: string | null): string | null {
  const time = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(time) ? null : indiaDay(new Date(time));
}

/** Always the same number for the same text, so a choice looks random but a test can repeat it. */
function numberFrom(text: string): number {
  let hash = 0x811c9dc5;
  for (const char of text) hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193) >>> 0;
  return (hash ^ (hash >>> 15)) >>> 0;
}

const pick = <T>(options: T[], seed: string): T => options[numberFrom(seed) % options.length];

/** Cuts between whole letters, because in Hindi one letter can be several characters. */
function shorten(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  let short = "";
  for (const { segment } of new Intl.Segmenter().segment(clean)) {
    if (short.length + segment.length > max - 1) break;
    short += segment;
  }
  return `${short.trimEnd()}…`;
}

const fill = (line: string, values: Record<string, string>) =>
  line.replace(/\{(\w+)\}/g, (hole, key: string) => values[key] ?? hole);

/** "Mummy", "Mummy aur Rohan" or "Mummy, Rohan aur 1 aur". Someone who asked twice is named once. */
function whoIsWaiting(tasks: ReminderTask[], max: number): string {
  const people = new Map(tasks.map(({ name }) => [name.trim().toLowerCase(), shorten(name, max)]));
  const [first, second, ...rest] = people.values();
  if (!second) return first;
  return rest.length === 0 ? `${first} aur ${second}` : `${first}, ${second} aur ${rest.length} aur`;
}

/** Two evenings at most. The promised day always gets its one alert, and another only for a new promised time. */
function isDue(task: ReminderTask, kind: ReminderKind, today: string): boolean {
  if (task.closed || task.done || task.sensitive) return false;
  if (kind === "evening") return task.sentCount < MAX_EVENINGS;
  return dayOf(task.promisedAt) === today && task.dayAlertFor !== task.promisedAt;
}

/** The one alert to send now, or null. Never more than one, whatever the number of tasks. */
export function pickReminder(
  tasks: ReminderTask[], kind: ReminderKind, now: Date,
): { title: string; body: string; taskIds: string[] } | null {
  const today = indiaDay(now);
  const due = tasks
    .filter((task) => isDue(task, kind, today))
    .sort((a, b) => (dayOf(a.promisedAt) ?? "9").localeCompare(dayOf(b.promisedAt) ?? "9") || a.id.localeCompare(b.id));
  if (due.length === 0) return null;

  const [task] = due;
  const seed = `${task.id} ${today} ${kind}`;
  const mood = task.mood === "surprise" ? pick(MOODS, seed) : task.mood;
  const title = `${kind === "evening" ? "Shaam ki yaad" : "Aaj ka vaada"}: ${whoIsWaiting(due, MAX_NAME)}`;
  const taskIds = due.map(({ id }) => id);
  if (due.length > 1) return { title, body: fill(GROUP_LINES[mood], { names: whoIsWaiting(due, MAX_NAME - 6) }), taskIds };

  const line = pick(REMINDER_LINES[mood], `line ${seed}`);
  const name = shorten(task.name, MAX_NAME);
  const room = MAX_BODY - fill(line, { name, task: "" }).length;
  return { title, body: fill(line, { name, task: shorten(task.summary, room) }), taskIds };
}

const icsTime = (date: Date) => date.toISOString().replace(/[-:]|\.\d+/g, "");
const icsText = (text: string) => text.replace(/\s+/g, " ").trim().replace(/[\\;,]/g, "\\$&");

/** A calendar line may hold 75 bytes. The rest goes on the next line, after a space. */
function fold(line: string): string {
  const rows = [""];
  let bytes = 0;
  for (const char of line) {
    const size = new TextEncoder().encode(char).length;
    if (bytes + size > 74) {
      rows.push("");
      bytes = 0;
    }
    rows[rows.length - 1] += char;
    bytes += size;
  }
  return rows.join("\r\n ");
}

/** The text of an .ics calendar file for one task. The name is empty for the user's own idea. */
export function calendarFile(task: { name: string; summary: string; promisedAt: string }): string {
  const start = new Date(task.promisedAt);
  const title = icsText(task.name ? `${task.name}: ${task.summary}` : task.summary);
  // The Z means UTC, so every phone shows it in its own time zone.
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Nirvah//Nirvah//EN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    // The same task gives the same id, so adding it twice does not make two entries.
    `UID:${numberFrom(`${task.name} ${task.summary}`).toString(16)}-${icsTime(start)}@nirvah`,
    `DTSTAMP:${icsTime(new Date())}`,
    `DTSTART:${icsTime(start)}`,
    `DTEND:${icsTime(new Date(start.getTime() + 30 * 60 * 1000))}`,
    `SUMMARY:${title}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${title}`,
    "TRIGGER:-PT1H",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].map(fold).join("\r\n");
}
