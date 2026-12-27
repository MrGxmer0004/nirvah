// Checks the reminders and the calendar file. No key, no network and no credits needed.
//   npx tsx voice-test/reminder-check.ts                    only the checks
//   npx tsx voice-test/reminder-check.ts lines              also prints every line, to read them aloud
//   npx tsx voice-test/reminder-check.ts ../test.ics        also writes a calendar file for tomorrow 6 PM in India, to open on a phone
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { GENDERED } from "../src/lib/gender";
import { GROUP_LINES, REMINDER_LINES, TASK_LINES, WHEN_LINES } from "../src/lib/reminderLines";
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
const MANY = 400;
/** Every body that this task can get, over many ids. */
const bodiesOf = (changes: Partial<ReminderTask>, kind: ReminderKind = "evening", now = NOW) =>
  new Set(Array.from({ length: MANY }, (_, i) => pickReminder([task({ ...changes, id: `id-${i}` })], kind, now)!.body));
const filled = (line: string, { name, summary } = task()) => line.replace("{name}", name).replace("{task}", summary);
// The second evening, after the promised time: every ordinary line, and the one about waiting.
assert.deepEqual(bodiesOf({ sentCount: 1 }), new Set([...Object.values(REMINDER_LINES).flat(), WHEN_LINES.timePassed.line].map((line) => filled(line))), "every line gets a turn");

// The lines that need a condition. Each shows when it is true, and never in the close case.
const FAR = "2026-12-29T00:30:00+05:30"; // two days on in India, less than 28 hours away
const NEAR = "2026-12-28T23:30:00+05:30";
const PLAIN = { summary: "Fix the shelf", sentCount: 1 };
type Case = [Partial<ReminderTask>, ReminderKind?];
const WHEN: Record<keyof typeof WHEN_LINES, { yes: Case[]; no: Case[] }> = {
  papa: { yes: [[{ name: "Papa" }], [{ name: "dad " }], [{ name: "Daddy" }, "promised_day"]], no: [[{ name: "Mummy" }], [{ name: "Papa's friend" }], [{ name: "Dadi" }], [{ name: "Papa", mood: "funny" }]] },
  noHurry: { yes: [[{ promisedAt: null }], [{ promisedAt: FAR }]], no: [[{ promisedAt: NEAR }], [{}], [{}, "promised_day"], [{ promisedAt: "2026-12-20T12:30:00Z" }], [{ promisedAt: FAR, mood: "proud" }]] },
  timePassed: { yes: [[{}], [{ promisedAt: "2026-12-20T12:30:00Z" }]], no: [[{ promisedAt: "2026-12-27T16:00:00Z" }], [{ promisedAt: null }], [{}, "promised_day"], [{ mood: "soft" }]] },
  promisedDay: { yes: [[{}, "promised_day"]], no: [[{}], [{ promisedAt: "2026-12-27T16:00:00Z" }], [{ mood: "proud" }, "promised_day"]] },
};
for (const [key, { yes, no }] of Object.entries(WHEN)) {
  const { mood, line } = WHEN_LINES[key as keyof typeof WHEN_LINES];
  for (const [cases, shows] of [[yes, true], [no, false]] as const) {
    for (const [changes, kind] of cases) {
      const one = task({ ...PLAIN, mood, ...changes });
      assert.equal(bodiesOf(one, kind).has(filled(line, { ...one, name: one.name.trim() })), shows, `${key} ${JSON.stringify(changes)} ${kind}`);
    }
  }
}

// The lines about one kind of task. [who asked, the task]
const KINDS_OF_TASK: Record<keyof typeof TASK_LINES, { yes: [string, string][]; no: [string, string][] }> = {
  collect: {
    yes: [["Mummy", "Collect the glasses from the shop"], ["Mummy", "Collect Mummy's glasses by Saturday, 6 PM"], ["Bua", "Pick up Bua's cooker"], ["Rohan", "Bring Rohan's charger"], ["Mummy", "Bring milk from the shop"], ["Mummy", "Collect her medicine"]],
    no: [["Mummy", "Collect the electricity bill"], ["Mummy", "Pick up Bua from the station"], ["Mummy", "Collect Rohan's parcel"], ["Mummy", "Collect the parcel for Riya"], ["Class teacher", "Bring a notebook"], ["Class teacher", "Bring the picnic form, Rs 250 and a photo"],
      ["Mummy", "Bring the books to the library"], ["Mummy", "Return the cooker"], ["Mummy", "Collect the glasses and pay the bill"], ["Mummy", "Pick up the kids from school"], ["Mummy", "Bring your notebook"], ["Mummy", "Pick up the phone when she calls"], ["Mummy", "Collect grandmother from the station"], ["Rohan", "Bring Rohan's notes to college"], ["Mummy", "Collect the money from the shop"], ["Mummy", "Remind Tanishq to collect the glasses"]],
  },
  callAsker: {
    yes: [["Mummy", "Call Mummy"], ["Mummy", "Call Mummy tonight"], ["Nani", "Video call Nani on Sunday"], ["Class teacher", "Call the class teacher by 5 PM"], ["Mummy", "Call me back"], ["Mummy", "Give Mummy a call"]],
    no: [["Mummy", "Call the plumber"], ["Mummy", "Call Papa"], ["Mummy", "Call Mummy's doctor"], ["Mummy", "Call Mummy a cab"], ["Mummy", "Call Mummy and Papa"], ["Rohan", "Call Rohan Sharma's office"], ["Mummy", "Tell Riya to call Mummy"], ["Mummy", "Phone the bank for Mummy"], ["Mummy", "Don't call Mummy today"], ["Mummy", "Call mummy to the station"]],
  },
  electricityBill: {
    yes: [["Papa", "Pay the electricity bill"], ["Papa", "Pay Papa's electricity bill by Friday"], ["Papa", "Pay this month's bijli bill online"], ["Papa", "Please pay the light bill"]],
    no: [["Papa", "Pay the phone bill"], ["Papa", "Collect the electricity bill"], ["Papa", "Print the electricity bill"], ["Papa", "Pay the electrician"], ["Papa", "Pay the electricity bill collector"], ["Papa", "Pay the electricity bill and the water bill"], ["Papa", "Pay Rohan back for the electricity bill"], ["Papa", "Ask Rohan to pay the electricity bill"], ["Papa", "Pay the phone and electricity bills"]],
  },
  bringHome: {
    yes: [["Mummy", "Buy milk, eggs and bread"], ["Mummy", "Buy a new bulb"], ["Mummy", "Bring vegetables home"], ["Rohan", "Get milk from the shop"], ["Mummy", "Bring home the umbrella"]],
    no: [["Mummy", "Pay the phone bill"], ["Mummy", "Bring Bua home from the station"], ["Mummy", "Bring the cake to school"], ["Mummy", "Buy a train ticket"], ["Mummy", "Buy a gift for Riya"], ["Rohan", "Buy a football"], ["Mummy", "Get home by 8 PM"], ["Mummy", "Return the milk bottles"], ["Mummy", "Get the tap fixed"], ["Mummy", "Bring the tailor home"], ["Mummy", "Buy a car"], ["Mummy", "Buy milk for the office party"], ["Mummy", "Sell the old sofa"], ["Mummy", "Buy milk and pay the rent"], ["Mummy", "Take the milk to Nani's home"]],
  },
  ticket: {
    yes: [["Papa", "Book a train ticket to Pune"], ["Papa", "Book Nani's flight ticket for Monday"], ["Papa", "Book two bus tickets"], ["Papa", "Book a flight to Delhi"], ["Papa", "Book tickets for the train to Pune"]],
    no: [["Papa", "Book a movie ticket"], ["Papa", "Book a cab to the train station"], ["Papa", "Book a bus for the picnic"], ["Papa", "Cancel the train ticket"], ["Papa", "Print the train ticket"], ["Papa", "Book a hotel near the bus stand"], ["Papa", "Book a train ticket and a hotel"], ["Papa", "Book a train station cab"], ["Papa", "Book a flight simulator"], ["Papa", "Book tickets for the training"]],
  },
  health: {
    yes: [["Mummy", "Go for a health check-up"], ["Mummy", "Book Dadi's eye checkup"], ["Mummy", "Visit the doctor on Monday"], ["Mummy", "Take Nani to the dentist"], ["Mummy", "Book a doctor's appointment"], ["Mummy", "Exercise for 30 minutes"], ["Mummy", "Go for a morning walk"], ["Mummy", "Take Papa for his check-up on Friday"], ["Mummy", "Take her to the doctor tomorrow"], ["Mummy", "Get a full body check-up"], ["Mummy", "Visit the doctor for a check-up"]],
    no: [["Mummy", "Call the doctor"], ["Mummy", "Collect the check-up report"], ["Mummy", "Take the dog for a check-up"], ["Mummy", "Get the car check-up done"], ["Class teacher", "Complete exercise 5"], ["Class teacher", "Do the maths exercise"], ["Mummy", "Pay the doctor's bill"], ["Mummy", "Check up on Rohan"], ["Mummy", "Walk the dog"], ["Mummy", "Book a cab to the doctor"], ["Mummy", "Visit the doctor's shop"], ["Mummy", "Take the parcel to the doctor"], ["Mummy", "See the doctor about the rent"], ["Mummy", "Go for a run to the shop"], ["Mummy", "Book a pest control check-up"], ["Mummy", "Take Riya's reports to the doctor"], ["Mummy", "Go to the doctor's house to return the keys"]],
  },
};
const taskLines = Object.values(TASK_LINES).map(({ line }) => line);
for (const [key, { yes, no }] of Object.entries(KINDS_OF_TASK)) {
  const { mood, line } = TASK_LINES[key as keyof typeof TASK_LINES];
  for (const [name, summary] of yes) {
    const only = new Set([filled(line, task({ name, summary }))]);
    assert.deepEqual(bodiesOf({ name, summary, mood }), only, summary);
    assert.ok(bodiesOf({ name, summary }).has([...only][0]), `surprise: ${summary}`);
    // Only on the first evening, alone, and in its own mood.
    for (const bodies of [bodiesOf({ name, summary, mood, sentCount: 1 }), bodiesOf({ name, summary, mood }, "promised_day"), bodiesOf({ name, summary, mood: "dramatic" })]) assert.ok(!bodies.has([...only][0]), summary);
    assert.ok(!pickReminder([task({ name, summary, mood }), task({ id: "b", name: "Zoya", mood })], "evening", NOW)!.body.includes([...only][0]));
  }
  for (const [name, summary] of no) {
    for (const wanted of [mood, "surprise"] as const) assert.ok(!bodiesOf({ name, summary, mood: wanted }).has(filled(line, task({ name, summary }))), `${key}: ${summary}`);
  }
}
// "Surprise me" chooses from every line that fits, and from nothing else.
assert.deepEqual(bodiesOf({ summary: "Bring milk home from the shop" }), new Set([filled(TASK_LINES.collect.line), TASK_LINES.bringHome.line]));
assert.equal(pickReminder([task({ summary: "Pay the electricity bill", mood: "funny", sensitive: true })], "evening", NOW), null);

// The lines themselves.
const long = "Venkatanarasimharajuvaripeta Subramaniam";
// The team lead's own lines, letter by letter. Three of them use a word that our other lines may not.
const CHOSEN = [
  "Bas yeh tick karo, phir collar upar. {name} ka kaam: {task}",
  'Itihaas yaad rakhega ki tumne yeh kaam kiya ya "kal" bola. {name} ka kaam: {task}',
  "Chota sa kaam hai, karke accha lagega. {name} ke liye: {task}",
  "Raaste mein ho toh {name} ka kaam yaad rakhna: {task}",
  "Bas ek kaam, aur din ban jayega. {name} ke liye: {task}",
  'Khaali haath mat aana, "ho gaya" leke aana. {name} ka kaam: {task}',
  "{name} ka kaam waiting list mein hai. Confirm kar do: {task}",
  "Humne intezaar kiya... aur hero aa gaya. {name} ka kaam: {task}",
  "Ek kaam mila tha tumhe. Yaad hai... ya bhool gaye? {name} ka kaam: {task}",
  'Itihaas mein do hi log hain: "ho gaya" wale aur "kal" wale. {name} ka kaam: {task}',
  "Collar ready rakho, bas ek tick baaki hai. {name} ka kaam: {task}",
  "Kaam pe dhyaan? Bilkul samajhdaar insaan. {name} ke liye: {task}",
  "Chota sa kaam hai, par Papa ko bada accha lagega: {task}",
  "Koi jaldi nahi, bas bhoolna mat. {name} ka kaam: {task}",
  "Humne intezaar kiya... aur karte hi reh gaye. {name} ka kaam: {task}",
  "Ek waada kiya tha tumne. Yaad hai... ya bhool gaye? {name} ka kaam: {task}",
  "Raaste mein ho toh {name} ka samaan le aana.",
  "Bas ek call. {name} ka din ban jayega.",
  "Bijli bill bhar do, warna mombatti wali date karni padegi. 🕯️",
  "Khaali haath ghar aaye toh apni zimmedari pe aana.",
  "Waiting list aapka wait nahi karegi.",
  "Sehat pe dhyaan? Bilkul samajhdaar insaan.",
];
const allLines = [...Object.values(REMINDER_LINES).flat(), ...Object.values(WHEN_LINES).map(({ line }) => line), ...taskLines];
for (const line of CHOSEN) assert.equal(allLines.filter((one) => one === line).length, 1, line);
// With a name of 24 letters, every line leaves at least 20 for the task.
for (const line of allLines.filter((one) => one.includes("{task}"))) assert.ok(120 - line.replace("{name}", "x".repeat(24)).replace("{task}", "").length >= 20, line);
const moods = Object.keys(REMINDER_LINES) as Mood[];
assert.deepEqual(moods, ["soft", "funny", "dramatic", "proud"]);
for (const mood of moods) {
  assert.ok(REMINDER_LINES[mood].length >= 3);
  for (const line of REMINDER_LINES[mood]) assert.match(line, /^[^{}]*\{name\}[^{}]*[:.] \{task\}$/, line);
  assert.match(GROUP_LINES[mood], /^\{names\}[^{}\d]*$/, mood);
  for (const line of [...REMINDER_LINES[mood], GROUP_LINES[mood]]) {
    assert.doesNotMatch(line, GENDERED, line);
    if (!CHOSEN.includes(line)) assert.doesNotMatch(line, /\d|\b(loge|logi|karoge|karogi|naraz|dukhi|udaas|disappoint\w*|bhool gay\w|streak|kaha|bola)\b/i, line);
  }
  for (let i = 0; i < 40; i++) {
    const one = pickReminder([task({ id: `${i}`, name: long, mood, summary: "Collect the reading glasses from the shop near the station, and pay the bill of ₹450 there" })], "evening", NOW)!;
    assert.ok(one.body.length < 121 && /: .{20,}$/.test(one.body), `${one.body.length} ${one.body}`);
    assert.doesNotMatch(one.body, /[{}]/);
  }
  const many = pickReminder([long, `${long} 2`, "C", "D"].map((name, i) => task({ id: `${i}`, name: `${i} ${name}`, mood })), "evening", NOW)!;
  assert.ok(many.body.length <= 120, `${many.body.length} ${many.body}`);
}
for (const { line } of [...Object.values(WHEN_LINES), ...Object.values(TASK_LINES)]) assert.doesNotMatch(line, GENDERED, line);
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
  for (const [when, { mood, line }] of Object.entries({ ...WHEN_LINES, ...TASK_LINES })) console.log(`\n${mood}, ${when}\n  ${line}`);
} else if (option) {
  const tomorrow = new Date(Date.now() + (24 + 5.5) * 60 * 60 * 1000).toISOString().slice(0, 10);
  writeFileSync(option, calendarFile({ name: "Mummy", summary: "Collect the glasses", promisedAt: `${tomorrow}T18:00:00+05:30` }));
  console.log(`${option} must show 6 PM on ${tomorrow}.`);
}
console.log("All reminder checks passed.");
