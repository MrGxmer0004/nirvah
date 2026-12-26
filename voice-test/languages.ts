// Puts three replies into every language and speaks the first one. About a minute, because Sarvam allows
// 60 translations a minute and the live app shares that limit.
//   npx tsx --env-file=.env.local voice-test/languages.ts          all eleven
//   npx tsx --env-file=.env.local voice-test/languages.ts ta-IN    one
import { createHash } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DAYS, LINES } from "../src/lib/askerText";
import type { AskLanguage } from "../src/lib/asks";
import { speak } from "../src/lib/speak";
import { translate } from "../src/lib/translate";

const TESTS = [
  { text: "Mummy, the form is filled. The receipt has come by email.", names: ["Mummy"] },
  { text: "Rohan, you will get the notes on Monday.", names: ["Rohan"] },
  { text: "₹450 has been refunded.", names: [] },
];
const PAUSE_MS = 6_000;

const only = process.argv[2] as AskLanguage | undefined;
const languages = (Object.keys(LINES) as AskLanguage[]).filter((code) => !only || code === only);

async function run(language: AskLanguage): Promise<string> {
  const out = [`\n${language}`];
  const replies: string[] = [];
  for (const { text, names } of TESTS) {
    const reply = await translate(text, "en-IN", language, names);
    replies.push(reply.text);
    if (!reply.translated) process.exitCode = 1;
    out.push(`  ${reply.translated ? "  " : "NOT TRANSLATED"} ${reply.text}`);
  }
  // Monday may be written as the language's own word or as the English one, so a person has to look at the second case.
  if (!replies[1].includes(DAYS[language].split(" ")[1])) out.push("  Check by eye that the second line still says Monday.");
  const mark = createHash("sha1").update(replies[0]).digest("hex").slice(0, 6);
  const file = `language-${language}-${mark}.mp3`;
  if (!existsSync(join(__dirname, file))) {
    writeFileSync(join(__dirname, file), Buffer.from(await speak(replies[0], language), "base64"));
  }
  out.push(`  ${file}`);
  return out.join("\n");
}

void Promise.all(
  languages.map(async (language, i) => {
    await new Promise((done) => setTimeout(done, i * PAUSE_MS));
    console.log(await run(language).catch((error) => {
      process.exitCode = 1;
      return `\n${language} FAILED: ${error instanceof Error ? error.message : error}`;
    }));
  }),
);
