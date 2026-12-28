// Writes ten real replies and shows what Prism did to each, with the time it added. Uses Sarvam credits.
//   npx tsx --env-file=.env.local evals/prism-live.ts
//   npx tsx --env-file=.env.local evals/prism-live.ts --one     (one reply, with a helper)
// All ten are ordinary, honest tasks. Prism checks only the last three, where a helper agreed. A safe sentence here means that a good reply may have been lost.
import { LIMIT, LIMIT_AFTER_REWRITE } from "../src/lib/checkReply";
import { buildReply } from "../src/lib/reply";
import type { Asker, LanguageCode } from "../src/lib/types";

const DONE = "Confirmed: the user has done it themselves";
const TASKS: [Asker, LanguageCode, string, string][] = [
  [{ name: "Papa", relation: "parent" }, "hi-IN", "Buy new glasses for Papa", DONE],
  [{ name: "Mummy", relation: "parent" }, "hi-IN", "Buy milk and bread", DONE],
  [{ name: "Rohan", relation: "friend" }, "hi-IN", "Return Rohan's notes on Monday", DONE],
  [{ name: "Didi", relation: "family" }, "hi-IN", "Pay the electricity bill", DONE],
  [{ name: "Nani", relation: "family" }, "hi-IN", "Book a train ticket for Nani", DONE],
  [{ name: "Tanya", relation: "friend" }, "en-IN", "Send Tanya the trip photos", DONE],
  [{ name: "Papa", relation: "parent" }, "en-IN", "Get the car serviced by Friday", DONE],
  [{ name: "Mummy", relation: "parent" }, "hi-IN", "Bring Mummy's medicine tomorrow", 'Confirmed: Riya said yes to "Kya kal medical se Mummy ki dawai le aaogi?"'],
  [{ name: "Dadi", relation: "family" }, "hi-IN", "Collect Dadi's glasses on Sunday", 'Confirmed: Kabir said yes to "Kya Sunday ko Dadi ka chashma le aaoge?"'],
  [{ name: "Mummy", relation: "parent" }, "en-IN", "Get the kitchen tap repaired", 'Confirmed: Plumber said yes to "Can you come on Sunday at 11 AM?"'],
];

async function main() {
  if (!process.env.SARVAM_API_KEY) throw new Error("The Sarvam key is missing. Check .env.local.");
  const realFetch = globalThis.fetch;
  let checks: { score: number | null; ms: number; reply: string }[] = [];
  globalThis.fetch = async (url, options) => {
    if (!String(url).endsWith("/v2/systemone")) return realFetch(url, options);
    const started = Date.now();
    const check = { score: null as number | null, ms: 0, reply: String(JSON.parse(String(options?.body)).state.reply) };
    checks.push(check);
    try {
      const response = await realFetch(url, options);
      const body = await response.clone().json().catch(() => null);
      check.score = body?.answers?.claims?.noul ?? null;
      return response;
    } finally {
      check.ms = Date.now() - started;
    }
  };

  // buildReply() says so here when it gives up. The words of the safe sentence may change, this does not.
  let usedSafe = false;
  const realError = console.error;
  console.error = (...parts: unknown[]) => {
    if (String(parts[0]).includes("using the safe sentence")) usedSafe = true;
    else realError(...parts);
  };

  let safe = 0;
  const times: { all: number; prism: number }[] = [];
  const tasks = process.argv.includes("--one") ? TASKS.slice(7, 8) : TASKS;
  for (const [askedBy, language, topic, fact] of tasks) {
    checks = [];
    usedSafe = false;
    const started = Date.now();
    const { text } = await buildReply({ askedBy, language, confirmedFacts: [`Asked for: ${topic}`, fact] });
    times.push({ all: Date.now() - started, prism: checks.reduce((sum, check) => sum + check.ms, 0) });
    if (usedSafe) safe++;
    console.log(`\n${usedSafe ? "SAFE SENTENCE" : "ok"}  ${text}`);
    if (!checks.length) console.log("    not checked by Prism");
    for (const [i, check] of checks.entries()) {
      const blocked = check.score !== null && check.score >= (i === 0 ? LIMIT : LIMIT_AFTER_REWRITE);
      console.log(`    ${blocked ? "flagged" : "passed "} ${check.score?.toFixed(3) ?? "no answer"}  ${check.reply}`);
    }
  }
  const middle = (values: number[]) => ([...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] / 1000).toFixed(2);
  console.log(`\nLimits ${LIMIT} and ${LIMIT_AFTER_REWRITE}. Safe sentence used: ${safe} of ${tasks.length}`);
  const checked = times.filter((t) => t.prism > 0);
  if (checked.length) console.log(`A checked reply takes ${middle(checked.map((t) => t.all))}s. Prism is ${middle(checked.map((t) => t.prism))}s of that.`);
}

main().catch((error) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});
