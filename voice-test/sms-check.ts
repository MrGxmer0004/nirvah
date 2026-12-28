// Quick checks for the SMS, WhatsApp and Google Calendar links. No key and no network needed.
//   npx tsx voice-test/sms-check.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { askerText } from "../src/lib/askerText";
import { LANGUAGE_NAMES, type AskLanguage } from "../src/lib/asks";
import { googleCalendarLink } from "../src/lib/reminders";
import { buildSmsLink, buildWhatsAppLink } from "../src/lib/sms";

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

// WhatsApp gets digits only, with the country code. A number it can't use is left out, never guessed.
const WHATSAPP_NUMBERS = {
  "": "", "98765 43210": "919876543210", "+91 98765-43210": "919876543210", "919876543210": "919876543210",
  "09876543210": "919876543210", "+44 7700 900123": "447700900123", "0542 2300000": "", "12345": "",
};
for (const [phone, number] of Object.entries(WHATSAPP_NUMBERS)) {
  const link = new URL(buildWhatsAppLink(phone, TEXTS.signs));
  assert.equal(link.origin + link.pathname, `https://wa.me/${number}`, phone);
  assert.equal(link.searchParams.get("text"), TEXTS.signs, phone);
}
for (const text of Object.values(TEXTS)) assert.equal(new URL(buildWhatsAppLink("", text)).searchParams.get("text"), text);

for (const language of Object.keys(LANGUAGE_NAMES) as AskLanguage[]) {
  const words = askerText(language);
  assert.match(words.sms("Asha"), /SMS/, language);
  assert.match(words.whatsApp("Asha"), /WhatsApp/, language);
  assert.doesNotMatch(words.whatsApp("Asha"), /SMS|[{}]/, language);
}

const calendar = new URL(googleCalendarLink({ name: "Mummy", summary: TEXTS.signs, promisedAt: "2026-12-29T16:00:00+05:30" }));
assert.equal(calendar.origin + calendar.pathname, "https://calendar.google.com/calendar/render");
assert.equal(calendar.searchParams.get("text"), `Mummy: ${TEXTS.signs}`);
assert.equal(calendar.searchParams.get("dates"), "20261229T103000Z/20261229T110000Z");
assert.equal(new URL(googleCalendarLink({ name: "", summary: "Read", promisedAt: "2026-12-29T16:00:00+05:30" })).searchParams.get("text"), "Read");

console.log("All message and calendar link checks passed.");
