// Quick checks for buildSmsLink(). No key and no network needed.
//   npx tsx voice-test/sms-check.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildSmsLink } from "../src/lib/sms";

const PHONE = "+91 00000 00000"; // made up: no Indian mobile number starts with 0

const TEXTS = {
  hindi: "मम्मी, दवाई शनिवार से पहले मिल जाएगी। रिया ले आएगी।",
  signs: "Notes & book? Room #4, 100% sure + free = yes",
  emoji: "Ho gaya 🎉👨‍👩‍👧",
  lines: "Namaste,\nkya dawai ready hai?",
};

for (const [name, text] of Object.entries(TEXTS)) {
  const link = buildSmsLink(PHONE, text);
  const [start, body, ...rest] = link.split("?body=");
  assert.equal(start, "sms:+910000000000", name);
  assert.equal(rest.length, 0, name);
  assert.doesNotMatch(body, /[&?#+\s]/, `${name}: a sign that would cut the text short`);
  assert.equal(decodeURIComponent(body), text, name);
}
assert.equal(buildSmsLink("", "Hi"), "sms:?body=Hi");

// The phone test page must hold exactly what the app would make.
const page = readFileSync(join(__dirname, "sms.html"), "utf8");
for (const text of [TEXTS.hindi, "Can you bring the notes & the book? Is 5 pm ok?", TEXTS.lines]) {
  assert.ok(page.includes(`href="${buildSmsLink(PHONE, text)}"`), `sms.html is missing: ${buildSmsLink(PHONE, text)}`);
}

console.log("All SMS link checks passed.");
