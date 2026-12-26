// Reads one photo and prints its text:  npx tsx --env-file=.env.local evals/photo.ts "C:\path\to\photo.jpg"
// Keep the photos outside this repo, which is public. No prescriptions, and cover real names and numbers.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { readPhoto } from "../src/lib/readPhoto";

async function main() {
  const path = process.argv[2];
  if (!path) throw new Error("Add the path of a JPG or PNG.");
  const type = /\.png$/i.test(path) ? "image/png" : /\.jpe?g$/i.test(path) ? "image/jpeg" : "";
  const started = Date.now();
  const text = await readPhoto(new File([readFileSync(path)], basename(path), { type }));
  console.log(`${text}\n\nTook ${((Date.now() - started) / 1000).toFixed(1)} seconds.`);
}

main().catch((error) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});
