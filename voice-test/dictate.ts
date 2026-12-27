// Sends each recording to Dictate and to Saaras, and prints both texts as a table for the pull request.
// Keep the recordings outside this repo: they must never be committed.
//   npx tsx --env-file=.env.local voice-test/dictate.ts ../recordings                 a folder, or single files
//   npx tsx --env-file=.env.local voice-test/dictate.ts ../recordings --names Nani,Meena,Kabir
import { readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { dictate } from "../src/lib/dictate";
import { callSarvam } from "../src/lib/sarvam";

const args = process.argv.slice(2);
const at = args.indexOf("--names");
const names = (at < 0 ? "Nani,Meena,Kabir" : args[at + 1] ?? "").split(",").filter(Boolean);
const files = args
  .filter((_, i) => at < 0 || (i !== at && i !== at + 1))
  .flatMap((path) => (statSync(path).isDirectory() ? readdirSync(path).sort().map((name) => join(path, name)) : [path]))
  .filter((path) => /\.(wav|mp3|m4a|mp4|aac|ogg|opus|webm|flac|amr)$/i.test(path));

/** The same request as src/app/api/transcribe/route.ts. */
async function saaras(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("model", "saaras:v4");
  form.append("mode", "codemix");
  form.append("language_code", "unknown");
  return (await callSarvam<{ transcript?: string }>("/speech-to-text", form)).transcript?.trim() ?? "";
}

const failed = (error: unknown) => {
  process.exitCode = 1;
  return `FAILED: ${error instanceof Error ? error.message : error}`;
};

async function compare(path: string): Promise<string> {
  const file = new File([readFileSync(path)], basename(path));
  const [clean, heard] = await Promise.all([
    dictate(file, names).then(({ text, languageCode }) => `${text} (${languageCode})`).catch(failed),
    saaras(file).catch(failed),
  ]);
  return `| ${file.name} | ${[clean, heard].map((text) => text.replace(/\|/g, "/").replace(/\s+/g, " ")).join(" | ")} |`;
}

if (files.length === 0) {
  console.log("Name a folder or a recording. See the top of this file.");
} else {
  void Promise.all(files.map(compare)).then((rows) =>
    console.log(["| Recording | Dictate | Saaras |", "|---|---|---|", ...rows].join("\n")),
  );
}
