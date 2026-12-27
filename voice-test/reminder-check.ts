// Checks the reminders and the calendar file. No key, no network and no credits needed.
//   npx tsx voice-test/reminder-check.ts                    only the checks
//   npx tsx voice-test/reminder-check.ts lines              also prints every line, to read them aloud
//   npx tsx voice-test/reminder-check.ts ../test.ics        also writes a calendar file for tomorrow 6 PM in India, to open on a phone
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { GENDERED } from "../src/lib/gender";
import { GROUP_LINES, REMINDER_LINES } from "../src/lib/reminderLines";
import { calendarFile, pickReminder, type Mood, type ReminderKind, type ReminderTask } from "../src/lib/reminders";

const NOW = new Date("2026-12-27T15:00:00Z"); // 8:30 PM in India
const KINDS: ReminderKind[] = ["evening", "promised_day"];
const task = (changes: Partial<ReminderTask> = {}): ReminderTask => ({
  id: "a", name: "Mummy", summary: "Collect the glasses from the shop", promisedAt: "2026-12-27T12:30:00Z",
  mood: "surprise", sentCount: 0, dayAlertFor: null, sensitive: false, done: false, closed: false, ...changes,
});

// Two evenings, then silence.
assert.ok(pickReminder([task({ sentCount: 0 })], "evening", NOW));
assert.ok(pickReminder([task({ sentCount: 1 })], "evening", NOW));
assert.equal(pickReminder([task({ sentCount: 2 })], "evening", NOW), null);
// The promised day gets its alert all the same: one, and another only for a new promised time.
const DUE = task().promisedAt!;
assert.ok(pickReminder([task({ sentCount: 2 })], "promised_day", NOW));
assert.equal(pickReminder([task({ dayAlertFor: DUE })], "promised_day", NOW), null);
assert.ok(pickReminder([task({ dayAlertFor: "2026-12-26T12:30:00Z" })], "promised_day", NOW), "it was promised for another day before");
assert.ok(pickReminder([task({ dayAlertFor: DUE, sentCount: 1 })], "evening", NOW), "the evening does not count it");
assert.deepEqual(pickReminder([task({ dayAlertFor: DUE }), task({ id: "b", name: "Rohan", sentCount: 2 })], "promised_day", NOW)!.taskIds, ["b"]);
for (const kind of KINDS) {
  assert.equal(pickReminder([task({ done: true })], kind, NOW), null, "done, but not told yet");
  assert.equal(pickReminder([task({ closed: true })], kind, NOW), null);
  assert.equal(pickReminder([task({ sensitive: true })], kind, NOW), null);
  assert.equal(pickReminder([], kind, NOW), null);
}

// Five tasks make one alert that names two people.
const five = ["Mummy", "Rohan", "Papa", "Nani", "Zoya"].map((name, i) => task({ id: `t${i}`, name }));
const alert = pickReminder(five, "evening", NOW)!;
assert.deepEqual(alert.taskIds, ["t0", "t1", "t2", "t3", "t4"]);
assert.ok(alert.body.includes("Mummy, Rohan aur 3 aur"), alert.body);
assert.doesNotMatch(alert.title + alert.body, /Papa|Nani|Zoya/);
assert.ok(pickReminder(five.slice(0, 3), "evening", NOW)!.title.endsWith("Mummy, Rohan aur 1 aur"));
assert.ok(pickReminder(five.slice(0, 2), "evening", NOW)!.title.endsWith("Mummy aur Rohan"));
assert.ok(pickReminder([task(), task({ id: "b", name: " mummy" })], "evening", NOW)!.title.toLowerCase().endsWith(": mummy"));

// A sensitive or closed task is never named and never counted.
const mixed = pickReminder([task(), task({ id: "b", name: "Secret", summary: "Send the OTP", sensitive: true }), task({ id: "c", name: "Old", closed: true }), task({ id: "d", name: "Finished", done: true })], "evening", NOW)!;
assert.deepEqual(mixed.taskIds, ["a"]);
assert.doesNotMatch(mixed.title + mixed.body, /Secret|OTP|Old|Finished|aur \d/);

// The promised day is the day in India, on a server that runs on UTC.
const on = (promisedAt: string | null, now: string) => pickReminder([task({ promisedAt })], "promised_day", new Date(now)) !== null;
assert.ok(on("2026-12-27T18:00:00Z", "2026-12-27T03:00:00Z"), "11:30 PM on the 27th is still the 27th");
assert.ok(!on("2026-12-27T18:00:00Z", "2026-12-28T03:00:00Z"));
assert.ok(on("2026-12-27T19:00:00Z", "2026-12-28T03:00:00Z"), "12:30 AM on the 28th is the 28th, though UTC says the 27th");
assert.ok(!on("2026-12-27T19:00:00Z", "2026-12-27T03:00:00Z"));
assert.ok(on("2026-12-27T23:30:00+05:30", "2026-12-26T18:30:00Z"), "midnight in India starts the day");
assert.ok(!on(null, "2026-12-27T03:00:00Z") && !on("soon", "2026-12-27T03:00:00Z"));

// "Surprise me" gives the same answer for the same task and day, and all moods get a turn.
assert.deepEqual(pickReminder([task()], "evening", NOW), pickReminder([task()], "evening", new Date("2026-12-27T15:45:00Z")));
const bodies = new Set(Array.from({ length: 400 }, (_, i) => pickReminder([task({ id: `id-${i}` })], "evening", NOW)!.body));
assert.equal(bodies.size, 12, "every line gets a turn");

// The lines themselves.
const long = "Venkatanarasimharajuvaripeta Subramaniam";
const moods = Object.keys(REMINDER_LINES) as Mood[];
assert.deepEqual(moods, ["soft", "funny", "dramatic", "proud"]);
for (const mood of moods) {
  assert.equal(REMINDER_LINES[mood].length, 3);
  for (const line of REMINDER_LINES[mood]) assert.match(line, /^[^{}]*\{name\}[^{}]*[:.] \{task\}$/, line);
  assert.match(GROUP_LINES[mood], /^\{names\}[^{}\d]*$/, mood);
  for (const line of [...REMINDER_LINES[mood], GROUP_LINES[mood]]) {
    assert.doesNotMatch(line, GENDERED, line);
    assert.doesNotMatch(line, /\d|\b(loge|logi|karoge|karogi|naraz|dukhi|udaas|disappoint\w*|bhool gay\w|streak|kaha|bola)\b/i, line);
  }
  for (let i = 0; i < 40; i++) {
    const one = pickReminder([task({ id: `${i}`, name: long, mood, summary: "Collect the reading glasses from the shop near the station, and pay the bill of ₹450 there" })], "evening", NOW)!;
    assert.ok(one.body.length < 121 && /: .{20,}$/.test(one.body), `${one.body.length} ${one.body}`);
    assert.doesNotMatch(one.body, /[{}]/);
  }
  const many = pickReminder([long, `${long} 2`, "C", "D"].map((name, i) => task({ id: `${i}`, name: `${i} ${name}`, mood })), "evening", NOW)!;
  assert.ok(many.body.length <= 120, `${many.body.length} ${many.body}`);
}
assert.ok(pickReminder([task({ name: "{task}", summary: "$& {name}" })], "evening", NOW)!.body.endsWith("$& {name}"));

// The calendar file.
const ics = calendarFile({ name: "Mummy", summary: "Buy milk, eggs; and bread\nfrom the shop. दवाई भी शनिवार से पहले लानी है, और बिल भी भरना है।", promisedAt: "2026-12-28T18:00:00+05:30" });
assert.match(ics, /\r\nDTSTART:20261228T123000Z\r\n/);
assert.ok(ics.endsWith("END:VCALENDAR\r\n") && !/[^\r]\n/.test(ics));
for (const row of ics.split("\r\n")) assert.ok(new TextEncoder().encode(row).length <= 75, row);
assert.ok(ics.replaceAll("\r\n ", "").includes("SUMMARY:Mummy: Buy milk\\, eggs\\; and bread from the shop."));
const uid = (text: string) => text.match(/UID:.*/)![0];
assert.equal(uid(ics), uid(calendarFile({ name: "Mummy", summary: "Buy milk, eggs; and bread\nfrom the shop. दवाई भी शनिवार से पहले लानी है, और बिल भी भरना है।", promisedAt: "2026-12-28T12:30:00Z" })));
// The user's own idea has no name in front of it.
assert.match(calendarFile({ name: "", summary: "Call the bank", promisedAt: "2026-12-28T12:30:00Z" }), /\r\nSUMMARY:Call the bank\r\n/);

const [option] = process.argv.slice(2);
if (option === "lines") {
  for (const mood of moods) console.log([`\n${mood}`, ...REMINDER_LINES[mood], GROUP_LINES[mood]].join("\n  "));
} else if (option) {
  const tomorrow = new Date(Date.now() + (24 + 5.5) * 60 * 60 * 1000).toISOString().slice(0, 10);
  writeFileSync(option, calendarFile({ name: "Mummy", summary: "Collect the glasses", promisedAt: `${tomorrow}T18:00:00+05:30` }));
  console.log(`${option} must show 6 PM on ${tomorrow}.`);
}
console.log("All reminder checks passed.");
