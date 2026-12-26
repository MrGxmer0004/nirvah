// Checks the dates that code works out. Needs no key and no credits:  npx tsx evals/times.ts
import { openSlots } from "../src/lib/suggestTime";

const SATURDAY_3PM = "2026-12-26T15:00";
// Words, first right slot, last right slot, how many slots, and the time now if it is not Saturday 3 PM. All India time.
const CASES: [string, string, string, number, string?][] = [
  ["Monday se pehle", "2026-12-26T18:00", "2026-12-27T20:00", 5],
  ["before Monday", "2026-12-26T18:00", "2026-12-27T20:00", 5],
  ["Somvaar se pehle", "2026-12-26T18:00", "2026-12-27T20:00", 5],
  ["सोमवार से पहले", "2026-12-26T18:00", "2026-12-27T20:00", 5],
  ["Aaj raat tak", "2026-12-26T18:00", "2026-12-26T20:00", 2],
  ["aaj shaam tak", "2026-12-26T18:00", "2026-12-26T18:00", 1],
  ["aaj 5 baje tak", "", "", 0],
  ["Kal subah", "2026-12-27T10:00", "2026-12-27T10:00", 1],
  ["Kal subah tak", "2026-12-26T18:00", "2026-12-27T10:00", 3],
  ["kal tak", "2026-12-26T18:00", "2026-12-27T20:00", 5],
  ["कल तक", "2026-12-26T18:00", "2026-12-27T20:00", 5],
  ["parso tak", "2026-12-26T18:00", "2026-12-28T20:00", 8],
  ["by Monday evening", "2026-12-26T18:00", "2026-12-28T18:00", 7],
  ["by 7pm tomorrow", "2026-12-26T18:00", "2026-12-27T18:00", 4],
  ["Shukravaar tak", "2026-12-26T18:00", "2027-01-01T20:00", 20],
  ["Saturday tak", "2026-12-26T18:00", "2026-12-26T20:00", 2],
  ["Saturday se pehle", "2026-12-26T18:00", "2027-01-01T20:00", 20],
  ["Kabhi bhi", "2026-12-26T18:00", "2027-01-02T10:00", 21],
  ["sabse pehle Ravi ko batana", "2026-12-26T18:00", "2027-01-02T10:00", 21],
  // Late at night, when the date in India and in UTC are different.
  ["kal tak", "2026-12-27T10:00", "2026-12-27T20:00", 3, "2026-12-26T23:30"],
  ["kal tak", "2026-12-27T10:00", "2026-12-28T20:00", 6, "2026-12-27T02:00"],
  ["Saturday tak", "2026-12-27T10:00", "2027-01-02T20:00", 21, "2026-12-26T21:00"],
  ["Friday tak", "2026-12-31T10:00", "2027-01-01T20:00", 6, "2026-12-31T09:00"],
];

let wrong = 0;
for (const [words, first, last, count, now = SATURDAY_3PM] of CASES) {
  const slots = openSlots("Do the thing", words, new Date(`${now}+05:30`))
    .map((at) => new Date(at + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 16));
  const right = slots.length === count && (count === 0 || (slots[0] === first && slots[slots.length - 1] === last));
  if (!right) wrong++;
  console.log(`${right ? "✓" : "✗"} ${words} (now ${now})${right ? "" : `: got ${slots.length}, ${slots[0]} to ${slots[slots.length - 1]}`}`);
}
console.log(`\nPassed: ${CASES.length - wrong}/${CASES.length}`);
if (wrong) process.exitCode = 1;
