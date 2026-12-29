import { splitDate } from "./shownTask";

// The days and clock times in someone's words, worked out by code. The ask page uses this in the browser too.

export const HOUR = 60 * 60 * 1000;
export const DAY = 24 * HOUR;
export const INDIA = 5.5 * HOUR; // India has one zone and no summer time, so the server's own zone never matters
const SLOT_HOURS = [10, 18, 20];

// The Hindi names need their ending, because Ravi and Mangal are also people.
const VAAR = "(?:v|w)a+r";
const WEEKDAYS = [
  `sunday|(?:ravi|it|et)${VAAR}|रविवार|इतवार`,
  `monday|som${VAAR}|सोमवार`,
  `tuesday|mangal${VAAR}|मंगलवार`,
  `wednesday|budh?${VAAR}|बुधवार`,
  `thursday|(?:guru?|brihaspati|veer)${VAAR}|गुरुवार|गुरूवार|बृहस्पतिवार|वीरवार`,
  `friday|shuk(?:ra|ar|r)?${VAAR}|शुक्रवार`,
  `saturday|shani(?:sh?char)?${VAAR}|शनिवार`,
];

const BEFORE = /(se|ke) (pehle|pehele|pahle|phle)|से पहले|before/;
const AFTER = /ke baad|के बाद|after/;
const UNTIL = /tak|tk|तक|by|until|till/;
const DAY_AFTER_TOMORROW = /parson?|परसों|परसो|day after tomorrow/;
const TOMORROW = /kal|कल|tomorrow/;
const TODAY = /aaj|aj|आज|today|tonight/;
const THIS_WEEK = /(is|iss) (hafte|week)|इस हफ़्ते|इस हफ्ते|this week|this weekend|weekend/;
// A clock time on one of these is on a day this file can't name.
const UNCLEAR_DAY = /weeks?|weekend|months?|days|hafte|hafta|mahine|mahina|din|tareekh|tarikh|हफ्ते|हफ़्ते|महीने|दिन|तारीख|तारीख़/;
const MONTHS = [
  "january|jan|जनवरी", "february|feb|फरवरी|फ़रवरी", "march|मार्च", "april|अप्रैल", "may|मई", "june|जून", "july|जुलाई",
  "august|aug|अगस्त", "september|sept|sep|सितंबर|सितम्बर", "october|oct|अक्टूबर|अक्तूबर", "november|nov|नवंबर|नवम्बर", "december|dec|दिसंबर|दिसम्बर",
].map((names) => names.normalize("NFC"));
const PARTS: [RegExp, number][] = [
  [/subah|subeh|सुबह|morning/, 10],
  [/dopahar|dopeher|दोपहर|afternoon/, 14],
  [/shaam|sham|शाम|evening/, 18],
  [/raat|रात|night|tonight/, 20],
];

const NUMBERS = [
  "one|ek|एक", "two|do|दो", "three|teen|tin|तीन", "four|cha+r|चार", "five|pa+nch|पाँच|पांच", "six|chh?eh?|chhah|छह|छः|छे|छ", "seven|sa+t|सात",
  "eight|aa?th|आठ", "nine|nau|नौ", "ten|das|दस", "eleven|gya+ra+h?|ग्यारह", "twelve|ba+ra+h?|बारह",
];
const NUMBER = `\\d{1,2}|${NUMBERS.join("|")}`;
const MARK = "am|pm|baje|bajey|bje|बजे|o clock";
const HALVES: [RegExp, number][] = [[/ (?:sa+d?dh?e|साढ़े|साड़े|साढे|half past) /, 0.5], [/ (?:sa[vw]a+|सवा|quarter past) /, 0.25], [/ (?:paune|pone|पौने|quarter to) /, -0.25]];
const DAY_OR_PART = "today|tonight|tomorrow|day after|on|in the|(?:sun|mon|tues|wednes|thurs|fri|satur)day";
// "4:30 pm", "saadhe chaar baje", "at 4 tomorrow" or "16:30".
const CLOCK = new RegExp(` (?:(?<half>saadhe|sava|paune) )?(?:(?<hour>${NUMBER})(?::(?<minutes>[0-5]\\d)| (?<spoken>00|1[3-9]|[2-5]\\d))? (?<mark>${MARK}) |at (?<at>${NUMBER}) (?=$|(?:${DAY_OR_PART}) )|(?<h24>\\d{1,2}):(?<m24>[0-5]\\d) )`);
// "4 se 5 baje" is a stretch of time, not one.
const RANGE = new RegExp(` (?:${NUMBER}) (?:(?:${MARK}) )?(?:(?:se|to|and|aur|ya|or|से|या|और) )?(?:${NUMBER}) (?:${MARK}) `);

const COUNT = `(?<count>\\d{1,3}|${NUMBERS.join("|")}|an?|half an|aadh[ea]|आधे|आधा)`;
const UNIT = "(?:(?<minutes>minutes?|mins?|मिनट)|(?<hours>hours?|hrs?|ghant[ea]|घंटे|घंटा|घण्टे))";
// "In 10 minutes" or "ek ghante baad". Not "for 30 minutes", which is how long it takes.
const FROM_NOW = [`in ${COUNT} ${UNIT}`, `${COUNT} ${UNIT} (?:mein|me|main|baad|bad|में|बाद|later|from now)`]
  .map((pattern) => new RegExp(` ${pattern} `.normalize("NFC")));

const has = (words: string, pattern: RegExp | string) =>
  new RegExp(` (?:${typeof pattern === "string" ? pattern : pattern.source}) `.normalize("NFC")).test(words);

/** Small letters and single spaces, with one spelling for the words around a clock time. */
function plainWords(spoken: string): string {
  let words = spoken.normalize("NFC").toLowerCase()
    .replace(/[∶：꞉]/g, ":")
    .replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x966))
    .replace(/(\d)[.:](?=\d\d(?!\d))/g, "$1:")
    .replace(/(^|[\s\d])([ap])(?:\.\s?m\b\.?| m\b)/g, "$1 $2m")
    .replace(/[^\p{L}\p{M}\p{N}:]+/gu, " ")
    .replace(/(\d)(am|pm|baje|bajey|bje|बजे)/g, "$1 $2")
    .replace(/:(?!\d)|(?<!\d):/g, " ")
    .trim().replace(/\s+/g, " ");
  words = ` ${words} `;
  for (const [i, name] of ["saadhe", "sava", "paune"].entries()) {
    words = words.replace(new RegExp(HALVES[i][0].source.normalize("NFC"), "g"), ` ${name} `);
  }
  // "Half past six" is a clock time, also without "o'clock".
  words = words.replace(new RegExp(` (saadhe|sava|paune) (${NUMBER}) (?!(?:${MARK}) )`.normalize("NFC"), "g"), " $1 $2 baje ");
  return words.replace(/ (?:dedh|डेढ\u093c?) (?=baje|बजे)/g, " saadhe 1 ").replace(/ (?:dh?a+i|ढाई) (?=baje|बजे)/g, " saadhe 2 ");
}

/** Midnight in India, `days` after today, as a UTC time in milliseconds. */
export function midnight(now: Date, days: number): number {
  return Math.floor((now.getTime() + INDIA) / DAY + days) * DAY - INDIA;
}

function allSlots(now: Date): number[] {
  const slots: number[] = [];
  for (let day = 0; day <= 7; day++) {
    for (const hour of SLOT_HOURS) {
      const at = midnight(now, day) + hour * HOUR;
      if (at > now.getTime() && at <= now.getTime() + 7 * DAY) slots.push(at);
    }
  }
  return slots;
}

/**
 * The hour in "5 baje", "4:30 pm", "at 4 tomorrow" or "noon", counted from midnight at the start of the named day.
 * "Raat 1 baje" is 25. sure is false when nobody said whether it is morning or evening.
 */
function clockHour(words: string): { hour: number; sure: boolean } | null {
  if (RANGE.test(words)) return null;
  const said = words.match(CLOCK)?.groups;
  if (!said) return has(words, "noon") ? { hour: 12, sure: true } : has(words, "midnight") ? { hour: 24, sure: true } : null;
  const number = said.hour ?? said.at ?? said.h24;
  let hour = /\d/.test(number) ? Number(number) : NUMBERS.findIndex((names) => new RegExp(`^(?:${names})$`).test(number)) + 1;
  if (hour > 23) return null;
  const minutes = Number(said.minutes ?? said.spoken ?? said.m24 ?? 0) / 60
    + (said.half ? HALVES[["saadhe", "sava", "paune"].indexOf(said.half)][1] : 0);
  if (hour === 0 || hour > 12) return { hour: hour + minutes, sure: true };

  const [morning, noon, evening, night] = PARTS.map(([part]) => has(words, part));
  const sure = said.mark === "am" || said.mark === "pm" || morning || noon || evening || night;
  if (said.mark === "am" || (morning && said.mark !== "pm")) hour %= 12;
  else if (said.mark === "pm") hour = (hour % 12) + 12;
  else if (night && (hour === 12 || hour < 5)) hour = (hour % 12) + 24; // the night goes on after midnight
  else if (noon ? hour < 10 : hour < 12 && (evening || night || hour < 8)) hour += 12;
  return { hour: hour + minutes, sure };
}

/** The minutes in "in 10 minutes" or "ek ghante baad", or null. */
function minutesFromNow(words: string): number | null {
  const said = FROM_NOW.map((pattern) => words.match(pattern)?.groups).find(Boolean);
  if (!said) return null;
  const { count } = said;
  const number = /^\d/.test(count) ? Number(count)
    : /^an?$/.test(count) ? 1
      : NUMBERS.findIndex((names) => new RegExp(`^(?:${names})$`.normalize("NFC")).test(count)) + 1 || 0.5;
  return Math.round(number * (said.hours ? 60 : 1)) || null;
}

/** Something for today, said when the usual times are over: about an hour from now, and never after midnight. */
function laterToday(now: Date): number {
  const inAnHour = Math.ceil((now.getTime() + 45 * 60_000) / (15 * 60_000)) * 15 * 60_000;
  const lastMinute = midnight(now, 1) - 60_000;
  return inAnHour <= lastMinute ? inAnHour : Math.max(lastMinute, now.getTime() + 60_000);
}

/** Days from today to "5 January", up to a year. */
function namedDate(words: string, now: Date): number | null {
  for (const [month, names] of MONTHS.entries()) {
    // "Class 7 may need it" is not a date.
    const after = names.startsWith("may") ? " (?:$|by|at|on|tak|ko|तक|को|\\d)" : " ";
    const found = words.match(new RegExp(` (\\d{1,2})(?:st|nd|rd|th)? (?:of )?(?:${names})(?=${after})`))
      ?? words.match(new RegExp(` (?:${names}) (\\d{1,2})(?:st|nd|rd|th)? (?!am |pm |baje |बजे )`));
    if (!found) continue;
    for (let day = 0; day <= 366; day++) {
      const india = new Date(midnight(now, day) + INDIA);
      if (india.getUTCMonth() === month && india.getUTCDate() === Number(found[1])) return day;
    }
  }
  return null;
}

/** How many days from today the words point to. The nearest one, if they name more than one. */
function namedDay(words: string, now: Date, sameDayIsOver: boolean): { day: number; clear: boolean } | null {
  const date = namedDate(words, now);
  if (date !== null) return { day: date, clear: true };
  const days: number[] = [];
  const today = new Date(now.getTime() + INDIA).getUTCDay();
  if (has(words, TODAY)) days.push(0);
  if (has(words, DAY_AFTER_TOMORROW)) days.push(2);
  else if (has(words, TOMORROW)) days.push(1);
  WEEKDAYS.forEach((names, weekday) => {
    if (!has(words, names)) return;
    const ahead = (weekday - today + 7) % 7;
    days.push(ahead === 0 && sameDayIsOver ? 7 : ahead);
  });
  if (days.length) return { day: Math.min(...days), clear: new Set(days).size === 1 && !has(words, UNCLEAR_DAY) };
  return has(words, THIS_WEEK) ? { day: (7 - today) % 7, clear: false } : null;
}

/** What the date words allow: one exact time, a time that is already over, or the open slots that fit. */
type Allowed = { exact: number } | { passed: true } | { slots: number[] };

/** Null when the words name no day or time. */
function narrow(words: string, now: Date, slots: number[], onThatDay = true): Allowed | null {
  const before = has(words, BEFORE);
  const until = has(words, UNTIL);
  const wait = minutesFromNow(words);
  if (wait && !before) return { exact: Math.ceil((now.getTime() + wait * 60_000) / 60_000) * 60_000 };
  const part = PARTS.find(([pattern]) => has(words, pattern))?.[1] ?? null;
  const clock = clockHour(words);
  let hour = clock?.hour ?? part;
  const named = namedDay(words, now, before || (!clock && !slots.some((at) => at < midnight(now, 1))));
  let day = named?.day ?? null;

  if (day === null) {
    if (hour === null || (clock && has(words, UNCLEAR_DAY))) return null;
    // "Shaam tak" with no day is the next evening there is. A clock time is one the user can be asked about.
    day = clock || midnight(now, 0) + hour * HOUR > now.getTime() ? 0 : 1;
  }
  // "Aaj 8 baje", said in the afternoon, is 8 in the evening.
  const over = (at: number) => midnight(now, day) + at * HOUR <= now.getTime();
  if (clock && !clock.sure && hour !== null && hour < 12 && over(hour) && !over(hour + 12)) hour += 12;
  const limit = midnight(now, day) + (hour ?? (before ? 0 : 24)) * HOUR;

  if (clock && (named?.clear ?? true)) {
    // Nearly a year ahead means the date was a few weeks ago.
    if (limit <= now.getTime() || day > 334) return { passed: true };
    if (has(words, AFTER)) return { slots: [limit, ...slots.filter((at) => at > limit && at < midnight(now, day + 1))] };
    if (!before && !until) return { exact: limit };
    const inTime = slots.filter((at) => at < limit);
    if (until) return { slots: [...inTime, limit] };
    return { slots: inTime.length ? inTime : [Math.max(limit - HOUR / 2, (now.getTime() + limit) / 2)] };
  }
  // "Kal subah" names the time itself. "Kal subah tak" leaves room before it.
  if (!before && !until && hour !== null && limit > now.getTime()) return { slots: [limit] };
  // "Sunday ko" is on that Sunday. "Sunday tak" may be earlier.
  if (onThatDay && !before && !until && hour === null && named?.clear) {
    const open = SLOT_HOURS.map((at) => midnight(now, day) + at * HOUR).filter((at) => at > now.getTime());
    if (open.length > 0) return { slots: open };
  }
  const inTime = slots.filter((at) => (before || hour === null ? at < limit : at <= limit));
  // "Aaj" said at 10 PM is still today, not tomorrow evening.
  return { slots: inTime.length === 0 && day === 0 && has(words, TODAY) ? [laterToday(now)] : inTime };
}

/** What the words allow in the next 7 days, or later if they name a later date. */
export function allowedTimes(summary: string, dueSpoken: string | null, now: Date): Allowed {
  const slots = allSlots(now);
  const said = plainWords(dueSpoken ?? "");
  // "Tell Nikhil his Wednesday class is cancelled" has to reach him before Wednesday.
  const onThatDay = !/^(tell|inform|let)\s/i.test(summary);
  if (!clockHour(said)) {
    // The model sometimes leaves the clock time out of the date words. Only a date that ends the summary is the task's own.
    const ending = plainWords(splitDate(summary)?.when ?? "");
    if (clockHour(ending)) return narrow(`${said.trimEnd()}${ending}`, now, slots, onThatDay) ?? { slots };
  }
  // The date words may be in a language this file can't read. The summary is always in English.
  return narrow(said, now, slots, onThatDay) ?? narrow(plainWords(summary), now, slots, onThatDay) ?? { slots };
}

// "At 8, no no, keep it at 9": what comes last counts.
const CORRECTION = / (?:no no|nahi nahi|nahin nahin|नहीं नहीं|sorry|actually) /;

/** The one clock time in the words. Undefined when there are two and it isn't clear which one is meant. */
function oneClock(words: string) {
  const last = ` ${words.split(CORRECTION).pop()!.trim()} `;
  const meant = clockHour(last) ? last : words;
  const first = meant.match(CLOCK);
  if (RANGE.test(meant) || (first && CLOCK.test(meant.slice(first.index! + first[0].length - 1)))) return undefined;
  return clockHour(meant);
}

/**
 * When an ask is for, if its words say so: "tomorrow at 10 am", "kal subah", "by Friday". A day alone means 8 PM.
 * With `picked`, the asker chose a day by hand, and only a clock time that fits it counts.
 * Null when the words don't settle it, and then the asker is asked.
 */
export function timeInWords(text: string, time: number, picked?: string): string | null {
  const now = new Date(time);
  const words = plainWords(text);
  const wait = minutesFromNow(words);
  if (wait && !picked && !has(words, BEFORE)) return new Date(Math.ceil((time + wait * 60_000) / 60_000) * 60_000).toISOString();
  const clock = oneClock(words);
  if (clock === undefined || has(words, AFTER)) return null;
  const named = namedDay(words, now, has(words, BEFORE));
  if (named && (!named.clear || named.day > 334)) return null;
  if (!named && clock && has(words, UNCLEAR_DAY)) return null;
  const pickedDay = picked ? Math.floor((new Date(picked).getTime() - midnight(now, 0)) / DAY) : null;
  if (pickedDay !== null && (!clock || (named && named.day > pickedDay))) return null;
  let day = named?.day ?? pickedDay ?? 0;

  if (clock) {
    let at = midnight(now, day) + clock.hour * HOUR;
    // "Aaj 9 baje", written in the afternoon, is 9 in the evening.
    if (at <= time && !clock.sure && clock.hour < 12) at += 12 * HOUR;
    // "At 10 am" with no day, written at night, is tomorrow.
    if (at <= time && !named && !picked) at = midnight(now, 1) + clock.hour * HOUR;
    return at > time ? new Date(at).toISOString() : null;
  }
  if (!named) return null;
  if (has(words, BEFORE)) day -= 1;
  const part = PARTS.find(([pattern]) => has(words, pattern))?.[1] ?? 20;
  const at = midnight(now, day) + part * HOUR;
  if (at > time) return new Date(at).toISOString();
  const lastMinute = midnight(now, day + 1) - 60_000;
  return lastMinute > time ? new Date(lastMinute).toISOString() : null;
}
