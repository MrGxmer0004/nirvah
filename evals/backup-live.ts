// 105B fails on purpose, and the real backup model has to answer. Three short tasks, so it uses a few Sarvam credits.
//   npx tsx --env-file=.env.local evals/backup-live.ts
import { understandRecap } from "../src/lib/understand";

const RECAPS = [
  "Papa bol rahe the bijli ka meter reading Neha ko bhej dena kal tak.",
  "My friend Tanya asked me to send her the trip photos by Thursday, but they're all on Zoya's phone.",
  "Nahi, bas aise hi baat hui. Mummy pooch rahi thi khana khaya ki nahi.",
];

async function main() {
  if (!process.env.SARVAM_API_KEY) throw new Error("The Sarvam key is missing. Check .env.local.");
  delete process.env.CHAT_MODEL;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) =>
    String(options?.body).includes('"model":"sarvam-105b"') ? new Response("{}", { status: 503 }) : realFetch(url, options);

  for (const recap of RECAPS) {
    const started = Date.now();
    const { hasRequest, askedBy, summary, dueSpoken, blocker, steps } = await understandRecap(recap);
    console.log(`\n${recap}\n${JSON.stringify({ hasRequest, askedBy, summary, dueSpoken, blocker, steps }, null, 2)}`);
    console.log(`Took ${((Date.now() - started) / 1000).toFixed(1)}s.\n`);
  }
}

main().catch((error) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});
