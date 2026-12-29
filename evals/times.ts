// Checks the dates that code works out. Needs no key and no credits:  npx tsx evals/times.ts
import { allowedTimes, timeInWords } from "../src/lib/saidTime";

const SATURDAY_3PM = "2026-12-26T15:00";
// Words, first right slot, last right slot, how many slots, and the time now if it is not Saturday 3 PM. All India time.
const CASES: [string, string, string, number, string?][] = [
  ["Monday se pehle", "2026-12-26T18:00", "2026-12-27T20:00", 5],
  ["before Monday", "2026-12-26T18:00", "2026-12-27T20:00", 5],
  ["Somvaar se pehle", "2026-12-26T18:00", "2026-12-27T20:00", 5],
  ["सोमवार से पहले", "2026-12-26T18:00", "2026-12-27T20:00", 5],
  ["Aaj raat tak", "2026-12-26T18:00", "2026-12-26T20:00", 2],
  ["aaj shaam tak", "2026-12-26T18:00", "2026-12-26T18:00", 1],
  // A last time is one of the times on offer.
  ["aaj 5 baje tak", "2026-12-26T17:00", "2026-12-26T17:00", 1],
  ["by 4pm", "2026-12-26T16:00", "2026-12-26T16:00", 1],
  ["by 4 p.m. tomorrow", "2026-12-26T18:00", "2026-12-27T16:00", 4],
  ["kal shaam saadhe 5 baje tak", "2026-12-26T18:00", "2026-12-27T17:30", 4],
  ["before 4pm tomorrow", "2026-12-26T18:00", "2026-12-27T10:00", 3],
  ["aaj 5 baje se pehle", "2026-12-26T16:30", "2026-12-26T16:30", 1],
  ["after 4pm tomorrow", "2026-12-27T16:00", "2026-12-27T20:00", 3],
  ["by 10 January, 4 pm", "2026-12-26T18:00", "2027-01-10T16:00", 22],
  // Not one time, so Sarvam still helps to pick.
  ["kal 4 se 5 baje", "2026-12-27T10:00", "2026-12-27T20:00", 3],
  ["next week at 4pm", "2026-12-26T18:00", "2027-01-02T10:00", 21],
  ["Kal subah", "2026-12-27T10:00", "2026-12-27T10:00", 1],
  ["Kal subah tak", "2026-12-26T18:00", "2026-12-27T10:00", 3],
  ["kal tak", "2026-12-26T18:00", "2026-12-27T20:00", 5],
  ["कल तक", "2026-12-26T18:00", "2026-12-27T20:00", 5],
  ["parso tak", "2026-12-26T18:00", "2026-12-28T20:00", 8],
  ["by Monday evening", "2026-12-26T18:00", "2026-12-28T18:00", 7],
  ["by 7pm tomorrow", "2026-12-26T18:00", "2026-12-27T19:00", 5],
  ["Shukravaar tak", "2026-12-26T18:00", "2027-01-01T20:00", 20],
  ["Saturday tak", "2026-12-26T18:00", "2026-12-26T20:00", 2],
  ["Saturday se pehle", "2026-12-26T18:00", "2027-01-01T20:00", 20],
  // On that day, not earlier. A last day stays a last day.
  ["Sunday ko", "2026-12-27T10:00", "2026-12-27T20:00", 3],
  ["on Sunday", "2026-12-27T10:00", "2026-12-27T20:00", 3],
  ["Sunday", "2026-12-27T10:00", "2026-12-27T20:00", 3],
  ["रविवार को", "2026-12-27T10:00", "2026-12-27T20:00", 3],
  ["Wednesday ko", "2026-12-30T10:00", "2026-12-30T20:00", 3],
  ["by Wednesday", "2026-12-26T18:00", "2026-12-30T20:00", 14],
  ["before Wednesday", "2026-12-26T18:00", "2026-12-29T20:00", 11],
  ["रविवार तक", "2026-12-26T18:00", "2026-12-27T20:00", 5],
  ["kal", "2026-12-27T10:00", "2026-12-27T20:00", 3],
  ["10 January ko", "2027-01-10T10:00", "2027-01-10T20:00", 3],
  ["Saturday ko", "2026-12-26T18:00", "2026-12-26T20:00", 2],
  // No open time is left today, so it is the same day next week.
  ["Saturday ko", "2027-01-02T10:00", "2027-01-02T20:00", 3, "2026-12-26T21:00"],
  ["शनिवार को", "2027-01-02T10:00", "2027-01-02T20:00", 3, "2026-12-26T21:00"],
  ["Kabhi bhi", "2026-12-26T18:00", "2027-01-02T10:00", 21],
  ["sabse pehle Ravi ko batana", "2026-12-26T18:00", "2027-01-02T10:00", 21],
  // Late at night, when the date in India and in UTC are different.
  ["kal tak", "2026-12-27T10:00", "2026-12-27T20:00", 3, "2026-12-26T23:30"],
  ["kal tak", "2026-12-27T10:00", "2026-12-28T20:00", 6, "2026-12-27T02:00"],
  ["Saturday tak", "2026-12-27T10:00", "2027-01-02T20:00", 21, "2026-12-26T21:00"],
  // Today stays today, also when the usual times are over.
  ["today", "2026-12-28T23:30", "2026-12-28T23:30", 1, "2026-12-28T22:43"],
  ["aaj raat tak", "2026-12-28T23:30", "2026-12-28T23:30", 1, "2026-12-28T22:43"],
  ["आज", "2026-12-28T23:59", "2026-12-28T23:59", 1, "2026-12-28T23:40"],
  ["tonight", "2026-12-28T23:15", "2026-12-28T23:15", 1, "2026-12-28T22:30"],
  ["shaam ko", "2026-12-29T18:00", "2026-12-29T18:00", 1, "2026-12-28T22:43"],
  ["Friday tak", "2026-12-31T10:00", "2027-01-01T20:00", 6, "2026-12-31T09:00"],
];

// Words with a clock time, and the time they mean, or "passed". The third is the summary, when the words alone don't say it.
const EXACT: [string, string, string?, string?][] = [
  ["10:45 PM today", "2026-12-28T22:45", undefined, "2026-12-28T22:43"],
  ["10∶45 PM today", "2026-12-28T22:45", undefined, "2026-12-28T22:43"],
  ["in 10 minutes", "2026-12-28T22:53", undefined, "2026-12-28T22:43"],
  ["in half an hour", "2026-12-28T23:13", undefined, "2026-12-28T22:43"],
  ["ek ghante baad", "2026-12-28T23:43", undefined, "2026-12-28T22:43"],
  ["10 मिनट में", "2026-12-28T22:53", undefined, "2026-12-28T22:43"],
  ["at 4pm tomorrow", "2026-12-27T16:00"],
  ["tomorrow at 4", "2026-12-27T16:00"],
  ["at 4 tomorrow", "2026-12-27T16:00"],
  ["4:30 p.m. tomorrow", "2026-12-27T16:30"],
  ["tomorrow, 16:30", "2026-12-27T16:30"],
  ["tomorrow at noon", "2026-12-27T12:00"],
  ["kal shaam 4 baje", "2026-12-27T16:00"],
  ["kal 4 baje", "2026-12-27T16:00"],
  ["kal char baje", "2026-12-27T16:00"],
  ["kal shaam saadhe chaar baje", "2026-12-27T16:30"],
  ["half past 4 pm tomorrow", "2026-12-27T16:30"],
  ["tomorrow at half past six", "2026-12-27T18:30"],
  ["half past six tomorrow", "2026-12-27T18:30"],
  ["quarter to five tomorrow", "2026-12-27T16:45"],
  ["kal saadhe chaar", "2026-12-27T16:30"],
  ["kal paune 5 baje", "2026-12-27T16:45"],
  ["kal dhai baje", "2026-12-27T14:30"],
  ["कल शाम चार बजे", "2026-12-27T16:00"],
  ["कल शाम साढ़े ४ बजे", "2026-12-27T16:30"],
  ["कल शाम 4 बजे", "2026-12-27T16:00"],
  ["kal subah 9 baje", "2026-12-27T09:00"],
  ["kal subah 5 baje", "2026-12-27T05:00"],
  ["kal dopahar 12 baje", "2026-12-27T12:00"],
  ["aaj raat 12 baje", "2026-12-27T00:00"],
  ["aaj raat 1 baje", "2026-12-27T01:00"],
  ["aaj raat 9 baje", "2026-12-26T21:00"],
  ["aaj 8 baje", "2026-12-26T20:00"],
  ["Tuesday ko 11 baje", "2026-12-29T11:00"],
  ["Saturday 5 pm", "2026-12-26T17:00"],
  ["5 January, 4 pm", "2027-01-05T16:00"],
  ["January 5 at 4 pm", "2027-01-05T16:00"],
  ["5 जनवरी शाम 4 बजे", "2027-01-05T16:00"],
  ["at 5pm", "2026-12-26T17:00"],
  // The model kept only a part of the words.
  ["tomorrow", "2026-12-27T16:00", "Remind Tanishq to complete his homework at 4 PM tomorrow"],
  // It is over, so the user is asked for a new one.
  ["aaj subah 10 baje", "passed"],
  ["at 2pm", "passed"],
  ["by 2pm today", "passed"],
  ["Saturday 11 am", "passed"],
  ["20 December, 4 pm", "passed"],
  ["aaj 5 baje", "passed", undefined, "2026-12-26T18:00"],
];

const india = (at: number) => new Date(at + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 16);
let wrong = 0;
for (const [words, right, summary = "Do the thing", now = SATURDAY_3PM] of EXACT) {
  const allowed = allowedTimes(summary, words, new Date(`${now}+05:30`));
  const got = "exact" in allowed ? india(allowed.exact) : "passed" in allowed ? "passed" : `${allowed.slots.length} slots`;
  if (got !== right) wrong++;
  console.log(`${got === right ? "✓" : "✗"} ${words} (now ${now})${got === right ? "" : `: got ${got}, not ${right}`}`);
}
for (const [words, first, last, count, now = SATURDAY_3PM] of CASES) {
  const allowed = allowedTimes("Do the thing", words, new Date(`${now}+05:30`));
  const slots = "slots" in allowed ? allowed.slots.map(india) : [];
  const right = slots.length === count && (count === 0 || (slots[0] === first && slots[slots.length - 1] === last));
  if (!right) wrong++;
  console.log(`${right ? "✓" : "✗"} ${words} (now ${now})${right ? "" : `: got ${slots.length}, ${slots[0]} to ${slots[slots.length - 1]}`}`);
}
// What the ask page reads by itself, at 11 PM on Tuesday 29 December. The last value is a day picked by hand.
const NIGHT = "2026-12-29T23:00";
const ASKS: [string, string | null, string?, string?][] = [
  ["Bring me clothes tomorrow at 10 am", "2026-12-30T10:00"],
  ["Bring me clothes tomorrow at 10 am", "2026-12-30T10:00", NIGHT, "2026-12-30T20:00"],
  ["Bring me clothes at 10 am", "2026-12-30T10:00"],
  ["kal subah 10 baje kapde le aana", "2026-12-30T10:00"],
  ["कल सुबह 10 बजे कपड़े ले आना", "2026-12-30T10:00"],
  ["tomorrow at 8 am, no no, 9 am", "2026-12-30T09:00"],
  ["Make it at 8, no no, keep it at 9 tomorrow", "2026-12-30T09:00"],
  ["Bring milk tomorrow", "2026-12-30T20:00"],
  ["Bring milk tomorrow evening", "2026-12-30T18:00"],
  ["Return my book by Friday", "2027-01-01T20:00"],
  ["Return my book before Friday", "2026-12-31T20:00"],
  ["Call me today", "2026-12-29T23:59"],
  ["aaj 9 baje aana", "2026-12-29T21:00", "2026-12-29T15:00"],
  ["Call me in 20 minutes", "2026-12-29T23:20"],
  ["Bring me clothes", null],
  ["Bring 10 apples", null],
  ["Good morning! Bring my bag", null],
  ["The shop is open 10 am to 6 pm", null],
  ["Come after 6 pm tomorrow", null],
  ["Bring it Friday at 5 pm", null, NIGHT, "2026-12-30T20:00"],
  ["Bring milk", null, NIGHT, "2026-12-30T20:00"],
];
for (const [words, right, now = NIGHT, picked] of ASKS) {
  const iso = (local: string) => new Date(`${local}+05:30`).toISOString();
  const at = timeInWords(words, Date.parse(iso(now)), picked && iso(picked));
  const got = at && india(Date.parse(at));
  if (got !== right) wrong++;
  console.log(`${got === right ? "✓" : "✗"} ask: ${words}${got === right ? "" : `: got ${got}, not ${right}`}`);
}
console.log(`\nPassed: ${CASES.length + EXACT.length + ASKS.length - wrong}/${CASES.length + EXACT.length + ASKS.length}`);
if (wrong) process.exitCode = 1;
