import { GROUP_LINES, ON_TIME_LINES, REMINDER_LINES, TASK_LINES, WHEN_LINES } from "./reminderLines";

// Only the words and the rules. Nothing here sends or saves anything.

export type Mood = "soft" | "funny" | "dramatic" | "proud";
export type ReminderKind = "evening" | "promised_day" | "on_time";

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

const TITLES: Record<ReminderKind, string> = { evening: "Shaam ki yaad", promised_day: "Aaj ka vaada", on_time: "Time ho gaya" };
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
  if (kind === "on_time") return true; // the timer in reminderStore already checked the time
  return dayOf(task.promisedAt) === today && task.dayAlertFor !== task.promisedAt;
}

/** Which of the extra lines are true for this alert. */
function whenLines({ name, promisedAt }: ReminderTask, kind: ReminderKind, now: Date): (keyof typeof WHEN_LINES)[] {
  const day = dayOf(promisedAt);
  const daysAway = day ? (Date.parse(day) - Date.parse(indiaDay(now))) / 86_400_000 : null;
  const isTrue: Record<keyof typeof WHEN_LINES, boolean> = {
    papa: /^(papa|dad|daddy)$/i.test(name.trim()),
    noHurry: daysAway === null || daysAway >= 2,
    timePassed: kind === "evening" && day !== null && Date.parse(promisedAt!) < now.getTime(),
    promisedDay: kind === "promised_day",
  };
  return (Object.keys(isTrue) as (keyof typeof WHEN_LINES)[]).filter((key) => isTrue[key]);
}

// ---- What kind of task is it? Every doubt means no, because an ordinary line always fits. ----

const DO_IT = "(?:bring|buy|get|collect|pick|fetch|call|phone|pay|book|send|return|give|take|drop|submit|finish|complete|fill|tell|ask|remind|clean|fix|order|print|help|go|visit|see|check|make|do|wash|cook|cancel)";
const TWO_JOBS = new RegExp(`[;&]|\\.\\s|(?:\\b(?:and|then|or|but)|,)\\s+(?:then\\s+|also\\s+)?${DO_IT}\\b`, "i");
/** After the thing itself: the end, or a time, a place or a reason. Not "bill receipt" and not "bill and rent". */
const END = "(?=[.!]?$|,?\\s+(?:by|before|on|at|in|this|next|today|tonight|tomorrow|now|online|for|of|from|to|after|when|with|every|daily|regularly|about|back)\\b)";
/** After an outing for someone's health: the end or a time. "See the doctor about the rent" is something else. */
const THEN = "(?=[.!]?$|,?\\s+(?:by|before|on|at|in|this|next|today|tonight|tomorrow|now|after|with|every|daily|regularly)\\b|\\s+for (?:\\d+|an?|her|his|the) (?:minutes|mins|hour|check-?up)\\b)";
const NOT_GOODS = /\b(bills?|forms?|documents?|papers?|receipts?|tickets?|reports?|results?|certificates?|photos?|money|cash|rent|fees?|payments?|donations?|signatures?|feedback|data|info|information|details|attendance|names|responses|garbage|trash|rs|online|amazon|flipkart|recharge|subscription|insurance|shares|stocks|house|flat|plot|plan)\b|₹/i;
const PEOPLE = /\b(mummy|mumma|mom|papa|dad|daddy|dadi|dada|nani|nana|bua|chacha|chachi|mama|mami|mausi|tai|didi|bhaiya|bhai|uncle|aunty|aunt|mother|father|grand(?:mother|father|ma|pa)|parents?|wife|husband|son|daughter|kids?|child|children|baby|brother|sister|cousin|friends?|guests?|him|them|everyone|someone|driver|doctor|plumber|electrician|tailor|maid|cook|teacher|sir|madam|boss|neighbou?rs?|students?|dog|cat)\b(?!['’]s)/i;
const PERSON = /^(\p{Lu}[\p{L}\p{M}]*|her|him|them|(her|his|my|your) \p{Ll}+)$/u;
const CHECK_UP = "(?:(?:for|an?|the|her|his|their|your|my|full|body|health|medical|eye|dental|heart|sugar|bp|blood|routine|regular|yearly|annual|monthly|doctor|\\S+'s) )*check[- ]?ups?";
const AT_HOME = /^(mummy|mumma|mom|papa|dad|daddy|dadi|dada|nani|nana|didi|bhaiya|bhai)$/i;
const GROCERIES = /\b(milk|bread|eggs?|butter|curd|dahi|paneer|vegetables?|veggies|sabzi|fruits?|bananas?|onions?|potatoes|tomatoes|rice|atta|flour|dal|sugar|salt|oil|tea|coffee|biscuits|snacks|sweets|groceries|ration)\b/i;

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The kinds of task this one surely is. The summary is one English line that starts with what to do. */
function kindsOf(task: ReminderTask): (keyof typeof TASK_LINES)[] {
  const summary = task.summary.replace(/’/g, "'").replace(/\s+/g, " ").trim().replace(/^please\s+/i, "");
  if (TWO_JOBS.test(summary)) return [];
  const asker = escaped(task.name.replace(/’/g, "'").replace(/\s+/g, " ").trim());
  const starts = (pattern: string) => new RegExp(`^(?:${pattern})`, "i").test(summary);
  const oneThing = !/\b(and|or)\b/i.test(summary);

  // "Collect the glasses", "Bring Mummy's shawl home". A name on its own ("Pick up Bua") is a person, not a thing.
  const [, verb = "", things = ""] = summary.match(/^(collect|pick up|fetch|bring|buy|get)\s+(.+)$/i) ?? [];
  const does = verb.toLowerCase();
  const rest = things.replace(/^(back|home)\s+/i, "");
  const areGoods = /^(\p{Ll}|\d|(A|The|Some)\s|[\p{L}\p{M}]+( [\p{L}\p{M}]+)?'s\s)/u.test(rest) && !NOT_GOODS.test(things)
    && !PEOPLE.test(things.replace(new RegExp(`\\b(for|to) ${asker}\\b`, "i"), "")) && !/\bto\s+(?!home\b)/i.test(things.replace(new RegExp(`\\bto ${asker}\\b`, "i"), ""));
  const others = things.replace(new RegExp(`\\b(for )?${asker}('s)?(?![\\p{L}\\p{M}])`, "giu"), "");
  const forAsker = !/'s\s|\b(my|your)\b|\bfor (?!(dinner|lunch|breakfast|home|the|a|her|him|them|tomorrow|today|\d)\b)/i.test(others);
  const saysAsker = others !== things || /\b(her|his)\b/i.test(things);
  const elsewhere = /\b(office|school|college|hostel|car|bike|scooter)\b/i.test(things);
  const getsHome = /\bhome\b/i.test(things) && !/\b(at|from|for) home\b/i.test(things);

  const is: Record<keyof typeof TASK_LINES, boolean> = {
    // A teacher's "Bring a notebook" is not the teacher's thing, so there it has to say so.
    collect: areGoods && forAsker && !/^the (phone|call)\b/i.test(things) && (["collect", "pick up", "fetch"].includes(does) || (does === "bring" && (saysAsker || /\bfrom (?!home\b)/i.test(things)))),
    callAsker: oneThing && starts(`(?:(?:video )?call|phone|ring)(?: back)? (?:me|(?:the )?${asker})${END}(?! to\\b)|give (?:me|${asker}) a (?:video )?call${END}`),
    electricityBill: oneThing && starts(`pay (?:(?:the|this|last|our|her|his|their|my|home|house|monthly|pending|\\S+'s) )*(?:electricity|electric|bijli|light) bill${END}`),
    bringHome: areGoods && !elsewhere && !/\bfor (?!(dinner|lunch|breakfast|home|the|a|her|him|them|tomorrow|today|\d)\b)/i.test(others)
      && (does === "buy" || does === "bring" ? getsHome || GROCERIES.test(things) || (does === "buy" && AT_HOME.test(task.name.trim())) : does === "get" && GROCERIES.test(things) && !/\w+ed\b/i.test(things)),
    ticket: oneThing && starts(
      `(?:book|reserve) (?:(?!(?:to|for|from|near|at|cab|taxi|auto|hotel|room)\\b)\\S+ ){0,4}?(?:(?:train|bus|flight|plane|air) (?:tickets?|seats?)|(?:train|flight))${END}`
      + `|(?:book|reserve) (?:(?!(?:to|for|from|near|at|movie|film|concert|match)\\b)\\S+ ){0,3}?tickets? (?:for|on) (?:a|the) (?:train|bus|flight)${END}`),
    health: oneThing && !/\b(dog|cat|pet|puppy|vet|car|bike|scooter|cycle|vehicle|laptop|computer|phone|ac|fridge|tv|machine)\b/i.test(summary) && (
      starts(
        `(?:go|get|book|schedule|have|attend) ${CHECK_UP}${THEN}`
        + `|(?:visit|see|consult|go to) (?:(?:the|a|her|his|their|your|my) )?(?:family |eye )?(?:doctor|dentist|physiotherapist)(?:'s clinic)?${THEN}`
        + `|(?:book|schedule|attend|go for|keep) (?:(?:the|a|an|her|his|their|your|my|\\S+'s) )*(?:doctor|dentist)(?:'s)? (?:appointment|visit)(?: for \\S+)?${THEN}`
        + `|(?:exercise|(?:do|get) (?:some|daily|morning) exercise|do (?:some )?yoga|work out|go to the gym|go for (?:a|an|her|his|your) (?:(?:morning|evening|daily) )?(?:walk|run|jog))${THEN}`)
      || PERSON.test(summary.match(new RegExp(`^(?:take|accompany) (.+?) (?:to (?:(?:the|a|her|his|their|your|my) )?(?:eye )?(?:doctor|dentist)|${CHECK_UP})${THEN}`, "i"))?.[1] ?? "")
    ),
  };
  return (Object.keys(is) as (keyof typeof TASK_LINES)[]).filter((key) => is[key]);
}

/** The line for one task. A line about its own kind of task comes first, on its first evening only. */
function lineFor(task: ReminderTask, kind: ReminderKind, mood: Mood, now: Date, seed: string): string {
  if (kind === "evening" && task.sentCount === 0) {
    const fitting = kindsOf(task).map((key) => TASK_LINES[key]).filter((one) => task.mood === "surprise" || one.mood === mood);
    if (fitting.length > 0) return pick(fitting, `line ${seed}`).line;
  }
  const extra = whenLines(task, kind, now).map((key) => WHEN_LINES[key]).filter((one) => one.mood === mood);
  return pick([...REMINDER_LINES[mood], ...extra.map(({ line }) => line)], `line ${seed}`);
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
  const title = `${TITLES[kind]}: ${whoIsWaiting(due, MAX_NAME)}`;
  const taskIds = due.map(({ id }) => id);
  if (due.length > 1) return { title, body: fill(GROUP_LINES[mood], { names: whoIsWaiting(due, MAX_NAME - 6) }), taskIds };

  const line = kind === "on_time" ? ON_TIME_LINES[mood] : lineFor(task, kind, mood, now, seed);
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

interface CalendarTask { name: string; summary: string; promisedAt: string }

const ENTRY_MS = 30 * 60 * 1000;

/** Opens Google Calendar with the task filled in. The user still presses save there. */
export function googleCalendarLink({ name, summary, promisedAt }: CalendarTask): string {
  const start = new Date(promisedAt);
  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: (name ? `${name}: ${summary}` : summary).replace(/\s+/g, " ").trim(),
    dates: `${icsTime(start)}/${icsTime(new Date(start.getTime() + ENTRY_MS))}`,
  });
  return `https://calendar.google.com/calendar/render?${query}`;
}

/** The text of an .ics calendar file for one task. The name is empty for the user's own idea. */
export function calendarFile(task: CalendarTask): string {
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
    `DTEND:${icsTime(new Date(start.getTime() + ENTRY_MS))}`,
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
