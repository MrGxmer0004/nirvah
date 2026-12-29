// The lines of the app in every language. No key, no network, no credits.
//   npx tsx voice-test/words-check.ts
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { LANGUAGE_NAMES, type AskLanguage } from "../src/lib/asks";
import { firstOurs, textIn } from "../src/lib/language";
import { inScriptOf } from "../src/lib/translate";
import { EN, type AppLines, type LineKey } from "../src/lib/words/en";

const LANGUAGES = Object.keys(LANGUAGE_NAMES) as AskLanguage[];
const keys = Object.keys(EN) as LineKey[];
const blanks = (line: string) => (line.match(/\{\w+\}/g) ?? []).sort().join();
const numbers = (line: string) => (line.match(/\d+/g) ?? []).sort().join();

async function linesOf(language: AskLanguage): Promise<AppLines> {
  if (language === "en-IN") return EN;
  return ((await import(`../src/lib/words/${language.slice(0, 2)}`)) as { lines: AppLines }).lines;
}

async function main() {
  for (const language of LANGUAGES) {
    const lines = await linesOf(language);
    assert.deepEqual(Object.keys(lines), keys, `${language}: the same lines, in the same order`);
    for (const key of keys) {
      const where = `${language} ${key}`;
      assert.ok(lines[key].trim(), `${where} is empty`);
      assert.equal(blanks(lines[key]), blanks(EN[key]), `${where}: the same {blanks}`);
      if (key !== "askedExample") assert.equal(numbers(lines[key]), numbers(EN[key]), `${where}: the same numbers`);
      if (key !== "dayTime") assert.ok(inScriptOf(lines[key].replace(/\{\w+\}/g, "") || "a", language) || /^[\s,{}\w]*$/.test(lines[key]), `${where}: the right script`);
    }
    // The part of a heading in green has to be in the heading.
    assert.ok(lines.waitingOne.includes(lines.waitingAccent) && lines.waitingMany.includes(lines.waitingAccent), language);
    assert.ok(lines.askedTitle.includes(lines.askedAccent), language);

    // A line that names a button uses the button's own words.
    assert.ok(lines.pageSaysDone.includes(`"${lines.done}"`), language);
    for (const key of ["alertsIphone", "alertsBrowser", "alertsNotSetUp", "alertsOff", "alertsPhone"] as const) {
      assert.ok(lines[key].includes(`“${lines.addToCalendar}”`), `${language} ${key}`);
    }

    const text = textIn(language, lines);
    const time = "2027-01-03T12:30:00.000Z"; // Sunday 3 January, 6 PM in India
    for (const shown of [text.time(time), text.byTime(time), text.byTime(time, true), text.yesByTime(time)]) {
      assert.ok(shown.includes("3") && shown.includes("6\u00a0PM") && !shown.includes("{"), `${language}: ${shown}`);
      if (language !== "en-IN") assert.doesNotMatch(shown, /Sun|Jan/);
    }
    for (const names of [["Mummy"], ["Mummy", "Rohan"], ["Mummy", "Rohan", "Riya", "Papa"]]) {
      const line = text.waitingFor(names);
      assert.ok(line.includes("Mummy") && !line.includes("{"), `${language}: ${line}`);
    }

    assert.equal(text.known("Nirvah has made its 10 calls for today. Try again tomorrow."), lines.callTenToday);
    // Nothing in English slips through, and nothing is left without words.
    const unknown = text.problem(new Error("Sarvam sent no audio."));
    if (language !== "en-IN") assert.equal(unknown, lines.failed);
    assert.equal(text.known(EN.threeToday), lines.threeToday);
    assert.equal(text.known(""), "");
    assert.equal(text.reason("Shops are open then."), language === "en-IN" ? "Shops are open then." : lines.reasonFits);
  }

  // One name is said once, however it is written.
  const english = textIn("en-IN", EN);
  assert.equal(english.waitingFor(["mummy", "Mummy "]), "Mummy is waiting on you");
  assert.equal(english.waitingFor(["Mummy", "Rohan", "Riya"]), "Mummy, Rohan and Riya are waiting on you");
  assert.equal(english.waitingFor(["Mummy", "Rohan", "Riya", "Papa"]), "Mummy, Rohan and 2 others are waiting on you");
  assert.equal(english.yesByTime("2027-01-03T12:30:00.000Z"), "Yes, by Sun 3 Jan, 6\u00a0PM");

  // The phone's own language, or the first one after it that we have.
  const phones: [string[], AskLanguage][] = [
    [["ta-IN", "en-IN"], "ta-IN"], [["hi"], "hi-IN"], [["or-IN"], "od-IN"], [["en-US", "hi-IN"], "en-IN"],
    [["fr-FR", "bn-BD"], "bn-IN"], [["hi-Latn-IN", "en-IN"], "en-IN"], [["fr-FR"], "en-IN"], [[], "en-IN"], [["constructor"], "en-IN"],
  ];
  for (const [wanted, ours] of phones) assert.equal(firstOurs(wanted), ours, wanted.join());

  // These reach the screen as whole sentences, so they are looked up word for word.
  const code = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((path) => /\.tsx?$/.test(path) && !path.startsWith(join("lib", "words")))
    .map((path) => readFileSync(join("src", path), "utf8")).join("\n");
  const ending = " “Add to calendar” works without them.";
  const written: LineKey[] = [
    "ownVoiceTick", "ownVoiceWords", "ownVoiceUsed", "ownVoiceOld", "ownVoiceShort", "ownVoiceToday", "ownVoiceFailed",
    "reasonSaid", "reasonQuiet", "reasonLast", "reasonChange", "reasonFits", "timePassed", "alertsIphone", "alertsBrowser", "alertsNotSetUp",
    "alertsOff", "alertsPhone", "threeToday", "notReached", "photoType", "photoBroken", "photoTooBig", "photoUnread", "tooManyAsks", "askGone", "pageGone", "ourSide",
    "writeOwner", "writeContact", "writePhone", "writeTask", "writeArea", "writeTime", "writeMax", "callNotSetUp", "callOnlyAgreed", "callHours", "callNotStarted", "callPrivate",
    "writeCode", "tickAgreed", "callWrongCode", "callTenWrong", "callOnlyMobile",
  ];
  for (const key of written) assert.ok(code.includes(EN[key].replace(ending, "")), `Nothing says "${EN[key]}" any more. Change it in words/ too.`);

  console.log(`${keys.length} lines in ${LANGUAGES.length} languages are complete.`);
}

main();
