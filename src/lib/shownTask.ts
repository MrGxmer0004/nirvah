import { inDays, indiaDay } from "./indiaTime";
import { topicOf, type SavedTask } from "./tasks";

// How a task is shown. The saved summary never changes: the suggested time and the reply are made from it.

const WEEKDAY = "(?:sun|mon|tues|wednes|thurs|fri|satur)day";
const MONTH = "(?:january|february|march|april|may|june|july|august|september|october|november|december)";
const DATE = `(?:the )?\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MONTH}(?:,? \\d{4})?|${MONTH} \\d{1,2}(?:st|nd|rd|th)?(?:,? \\d{4})?|the \\d{1,2}(?:st|nd|rd|th)|\\d{1,2}[/-]\\d{1,2}(?:[/-]\\d{2,4})?`;
const CLOCK = "\\d{1,2}(?:[:.]\\d{2})? ?[ap]\\.?m\\b\\.?|\\d{1,2}:\\d{2}|\\d{1,2} o['’]clock";
const PART = "(?:early |late )?(?:morning|afternoon|evening|night)|noon|midnight";
const RELATIVE = `(?:the )?day after tomorrow|tomorrow|today|tonight|(?:this|next|the) (?:week(?:end)?|month)|(?:the )?end of (?:the |this |next )?(?:day|week|month)|this (?:${PART})`;
const ONE = `(?:(?:this|next|coming) )?${WEEKDAY}|${DATE}|${CLOCK}|${RELATIVE}|${PART}`;
const DATES = `(?:${ONE})(?:(?:,? (?:at|on|around) |, ?| )(?:${ONE}))*`;

const LAST_DAY = "on or before|no later than|by|before|until|till";
const AT_THE_END = new RegExp(`^(.*?\\S),? ((${LAST_DAY}|on|at) (?:${DATES})|(?:${LAST_DAY}) ${MONTH}|(?:${RELATIVE})(?:,? (?:at )?(?:${ONE}))*)[.!]?$`, "i");
const IS_LAST_DAY = new RegExp(`^(?:${LAST_DAY}) `, "i");
const OTHER_DATE = new RegExp(`\\b(?:${LAST_DAY}|${WEEKDAY}|${RELATIVE})\\b`, "i");

/** "Buy milk by Saturday" in two parts. Null when no date ends it, or when it isn't clear what that date belongs to. */
export function splitDate(summary: string): { what: string; when: string } | null {
  const [, what, when] = summary.replace(/\s+/g, " ").trim().match(AT_THE_END) ?? [];
  // In "Pay before Monday for the trip on Sunday", Sunday is the day of the trip.
  if (!what || (!IS_LAST_DAY.test(when) && OTHER_DATE.test(what))) return null;
  // "5 PM" never splits over two lines.
  return { what, when: when[0].toUpperCase() + when.slice(1).replace(/(\d) (?=[ap]\.?m\b)/gi, "$1\u00a0") };
}

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** The day in "By Saturday", as "2027-01-02", counted from when it was said. Null when it isn't one clear day. */
function dayMeant(when: string, saidAt: number): string | null {
  const words = when.toLowerCase();
  // "Before Saturday" is not Saturday, and people disagree about "next Saturday".
  if (/^before |\bnext\b/.test(words)) return null;
  const days = Array.from({ length: 366 }, (_, ahead) => inDays(ahead, saidAt));
  const dates = [...words.matchAll(new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MONTHS.join("|")})|(${MONTHS.join("|")}) (\\d{1,2})\\b`, "g"))];
  const weekdays = DAYS.filter((day) => words.includes(day));
  if (dates.length > 1 || weekdays.length > 1) return null;
  if (dates.length === 1) {
    const [, day, month, monthFirst, dayAfter] = dates[0];
    const end = `-${String(MONTHS.indexOf(month ?? monthFirst) + 1).padStart(2, "0")}-${(day ?? dayAfter).padStart(2, "0")}`;
    const year = words.match(/\b\d{4}\b/)?.[0];
    return year ? year + end : days.find((one) => one.endsWith(end)) ?? null;
  }
  if (weekdays.length === 1) return days.find((one) => DAYS[new Date(one).getUTCDay()] === weekdays[0]) ?? null;
  if (words.includes("day after tomorrow")) return days[2];
  if (words.includes("tomorrow")) return days[1];
  return /\b(?:today|tonight|this (?:early |late )?(?:morning|afternoon|evening|night))\b/.test(words) ? days[0] : null;
}

/** The task in one line, without its date when the promised time next to it is on that same day. */
export function shownTopic(task: SavedTask): string {
  const topic = topicOf(task);
  // Before Sarvam has read an ask, this is what the person wrote, so it stays as it is.
  if (!task.promisedAt || task.closedAt || topic === task.transcript.trim()) return topic;
  const parts = splitDate(topic);
  const sameDay = parts && dayMeant(parts.when, Date.parse(task.createdAt)) === indiaDay(Date.parse(task.promisedAt));
  return sameDay ? parts.what : topic;
}

const FROM_PHOTO = /^[^\n:]{1,40} asked me:\s*/; // how AskScreen starts the text of a photo

/** The words the user checked, for a photo or a text of several lines: the summary leaves amounts out. */
export function fullText(task: Pick<SavedTask, "transcript" | "understood">): string | null {
  if (task.understood.sensitive) return null;
  const all = task.transcript.trim();
  const words = all.replace(FROM_PHOTO, "");
  const worthIt = words !== all || words.includes("\n");
  return worthIt && words && words !== task.understood.summary ? words : null;
}
