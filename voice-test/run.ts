// Saves MP3s to compare by ear. Existing files are skipped, so a rerun costs nothing.
//   npx tsx --env-file=.env.local voice-test/run.ts
// Then the best Hindi voice again, slower:
//   npx tsx --env-file=.env.local voice-test/run.ts slow simran_hi_conversation
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { speakWith } from "../src/lib/speak";
import type { LanguageCode } from "../src/lib/types";

const HINDI = {
  roman: "Mummy, dawai Saturday se pehle mil jayegi. Riya le aayegi.",
  devanagari: "मम्मी, दवाई सैटरडे से पहले मिल जाएगी। रिया ले आएगी।",
};
const ENGLISH = "Rohan, you'll get your notes on Monday. Aman has them.";
const HINDI_VOICES = ["simran_hi_conversation", "suman_hi_companion", "roopa_hi_conversational", "kabir_hi_conversational"];
const ENGLISH_VOICES = ["simran_en_conversation", "dev_en_conversational"];

interface Sample { file: string; text: string; language: LanguageCode; speaker: string; pace: number }

function hindi(speaker: string, pace: number): Sample[] {
  return Object.entries(HINDI).map(([script, text]) => ({
    file: `${speaker}__${script}${pace === 1 ? "" : `__pace-${pace}`}.mp3`,
    text, language: "hi-IN", speaker, pace,
  }));
}

function samples(): Sample[] {
  const [mode, voice] = process.argv.slice(2);
  if (mode === "slow" && voice) return hindi(voice, 0.9);
  if (mode) throw new Error("Use no arguments, or: slow <hindi voice>");
  return [
    ...HINDI_VOICES.flatMap((speaker) => hindi(speaker, 1)),
    ...ENGLISH_VOICES.map((speaker): Sample => ({ file: `${speaker}.mp3`, text: ENGLISH, language: "en-IN", speaker, pace: 1 })),
  ];
}

async function save({ file, text, language, speaker, pace }: Sample) {
  const path = join(__dirname, file);
  if (existsSync(path)) return console.log(`skipped  ${file}`);
  try {
    writeFileSync(path, Buffer.from(await speakWith(text, language, { speaker, pace }), "base64"));
    console.log(`saved    ${file}`);
  } catch (error) {
    process.exitCode = 1;
    console.log(`FAILED   ${file}: ${error instanceof Error ? error.message : error}`);
  }
}

void Promise.all(samples().map(save));
