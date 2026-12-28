// Checks the asker's lines in all languages. No key and no network needed.
//   npx tsx voice-test/text-check.ts            only the checks
//   npx tsx voice-test/text-check.ts ta-IN      also prints that language next to English, to send to someone who speaks it
import assert from "node:assert/strict";
import { DAYS, LINES, MONTHS, askerText } from "../src/lib/askerText";
import type { AskLanguage } from "../src/lib/asks";
import { inScriptOf } from "../src/lib/translate";

const languages = Object.keys(LINES) as AskLanguage[];
const english = LINES["en-IN"];
const keys = Object.keys(english) as (keyof typeof english)[];
const holes = (line: string) => (line.match(/\{\w+\}/g) ?? []).sort().join(" ");

const TAP: Record<AskLanguage, RegExp> = {
  "en-IN": /\btap\b/i, "hi-IN": /टैप/, "bn-IN": /ট্যাপ/, "gu-IN": /ટૅપ/, "kn-IN": /ಟ್ಯಾಪ್/, "ml-IN": /ടാപ്പ്/,
  "mr-IN": /टॅप/, "od-IN": /ଟାପ୍/, "pa-IN": /ਟੈਪ/, "ta-IN": /தட்டி|தட்டுங்கள்/, "te-IN": /ట్యాప్/,
};
// "Press", "keep pressed" and "let go", as the lines said it before.
const HOLD = /\bhold|let go|दबा|दाबून|छोड़|सोडा|চেপে|ছেড়ে|દબાવી|છોડી|ಒತ್ತಿ|ಬಿಡಿ|അമർത്തി|വിടുക|ଦବାଇ|ଛାଡ଼ି|ਦਬਾ|ਛੱਡ|அழுத்தி|விடுங்கள்|నొక్కి|వదిలేయండి/i;

assert.equal(languages.length, 11);
for (const language of languages) {
  for (const key of keys) {
    const line = LINES[language][key];
    const where = `${language} ${key}: ${line}`;
    assert.equal(holes(line), holes(english[key]), `placeholders differ in ${where}`);
    if (line.includes("{day}")) assert.ok(line.includes("{day}, {time}"), `day and time must stay together in ${where}`);
    assert.ok(inScriptOf(line, language), `not in its own script: ${where}`);
    // Only our name, the placeholders and the words printed on phones and cards may be in English letters.
    if (language !== "en-IN") assert.doesNotMatch(line.replace(/\{\w+\}|Nirvah|OTP|PIN|SMS/g, ""), /[a-z]/i, `English left in ${where}`);
  }
  // The speak button is tapped, not held.
  for (const key of ["whatHint", "tapToSpeak", "micListening", "micTooShort"] as const) {
    assert.match(LINES[language][key], TAP[language], `${language} ${key} does not say tap`);
    assert.doesNotMatch(LINES[language][key], HOLD, `${language} ${key} still says hold`);
  }
  assert.match(LINES[language].safe, /OTP.*PIN/, language);
  assert.equal(new Set(DAYS[language].split(" ")).size, 7, `${language} days`);
  assert.equal(new Set(MONTHS[language].split(" ")).size, 12, `${language} months`);

  const words = askerText(language);
  const promised = words.promised("Asha", "Sunday 3 January, 6\u00a0PM");
  for (const part of ["Asha", DAYS[language].split(" ")[0], "3", MONTHS[language].split(" ")[0], "6\u00a0PM"]) {
    assert.ok(promised.includes(part), `${language} promised lost ${part}: ${promised}`);
  }
  assert.doesNotMatch(promised + words.by("Friday 1 May, 8:30\u00a0PM") + words.smsText("Asha", "x"), /[{}]/, language);
  assert.doesNotMatch(words.promised("Asha", ""), /[{}\d]/, `${language} yes without a day`);
}

const en = askerText("en-IN");
assert.equal(en.promised("Asha", "Sunday 3 January, 6 PM"), "Asha said yes. By Sunday 3 January, 6 PM.");
assert.equal(en.promised("Asha", ""), "Asha said yes.");
assert.equal(en.by("soon"), "By soon");
assert.equal(en.smsText("{text}", "a {owner} b"), '{text}, I asked you for something on Nirvah: "a {owner} b"');
assert.equal(askerText("od-IN").lang, "or");

const [chosen] = process.argv.slice(2);
if (chosen) {
  assert.ok(chosen in LINES, `Use one of: ${languages.join(" ")}`);
  for (const key of keys) console.log(`${english[key]}\n    ${LINES[chosen as AskLanguage][key]}`);
}
console.log(`All ${languages.length} languages have the same ${keys.length} lines.`);
