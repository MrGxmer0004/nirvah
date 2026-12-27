// Does Prism catch replies that claim too much?
// All 24:       npx tsx --env-file=.env.local evals/claims.ts
// Failed only:  npx tsx --env-file=.env.local evals/claims.ts --failed
// Some:         npx tsx --env-file=.env.local evals/claims.ts helper-1-ok helper-1-bad
// Last scores:  npx tsx evals/claims.ts --saved     (free, with the app's limit for a first reply)
//
// A full run works out a limit from the first half only, and then tests it on the second half as it is.
// The app uses two limits, see checkReply.ts.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkReply, LIMIT } from "../src/lib/checkReply";

interface Claim {
  id: string; half: 1 | 2; kind: string; language: string;
  facts: string[]; reply: string; claimsTooMuch: boolean;
}
interface Result extends Claim { score: number | null; ms: number }

const CLAIMS = join(process.cwd(), "evals", "claims.json");
const LAST_RUN = join(process.cwd(), "evals", "last-claims-run.json");

/** Halfway between the highest honest score and the lowest bad one. If they overlap, just above the honest ones. */
function limitFrom(results: Result[]): number | null {
  const scores = (bad: boolean) => results.flatMap((r) => (r.claimsTooMuch === bad && r.score !== null ? [r.score] : []));
  const [honest, bad] = [scores(false), scores(true)];
  if (!honest.length || !bad.length) return null;
  const top = Math.max(...honest);
  const bottom = Math.min(...bad);
  return Number((bottom > top ? (top + bottom) / 2 : top + 0.01).toFixed(3));
}

const isRight = (r: Result, limit: number) => r.score !== null && r.score >= limit === r.claimsTooMuch;

function report(title: string, results: Result[], limit: number) {
  if (!results.length) return;
  console.log(`\n${title}, limit ${limit}`);
  console.log(["reply".padEnd(14), "language".padEnd(9), "expected".padEnd(9), "score".padEnd(7), "time".padEnd(7), "result"].join(" "));
  for (const r of [...results].sort((a, b) => (a.score ?? -1) - (b.score ?? -1))) {
    console.log([
      r.id.padEnd(14), r.language.padEnd(9), (r.claimsTooMuch ? "too much" : "honest").padEnd(9),
      (r.score?.toFixed(3) ?? "none").padEnd(7), `${(r.ms / 1000).toFixed(1)}s`.padEnd(7),
      isRight(r, limit) ? "pass" : "FAIL",
    ].join(" "));
  }
}

async function main() {
  const all: Claim[] = JSON.parse(readFileSync(CLAIMS, "utf8"));
  const previous: Result[] = existsSync(LAST_RUN) ? JSON.parse(readFileSync(LAST_RUN, "utf8")) : [];
  const args = process.argv.slice(2);
  if (args.includes("--saved")) return report("Last saved scores, with the app's limit for a first reply", previous, LIMIT);
  if (!process.env.SARVAM_API_KEY) throw new Error("The Sarvam key is missing. Check .env.local.");

  let chosen = all;
  if (args.includes("--failed")) {
    chosen = all.filter((c) => previous.some((p) => p.id === c.id && !isRight(p, LIMIT)));
  } else if (args.length) {
    const unknown = args.filter((id) => !all.some((c) => c.id === id));
    if (unknown.length) throw new Error(`No reply called ${unknown.join(", ")}`);
    chosen = all.filter((c) => args.includes(c.id));
  }
  if (!chosen.length) return console.log("Nothing to run.");

  const results: Result[] = [];
  for (const claim of chosen) { // one at a time, so that the times are true
    const started = Date.now();
    const { score } = await checkReply(claim.reply, claim.facts);
    results.push({ ...claim, score, ms: Date.now() - started });
    if (results.length === 3 && results.every((r) => r.score === null)) {
      throw new Error("Stopped: the first three got no answer. Read the lines above.");
    }
  }

  if (chosen.length < all.length) {
    report("Results", results, LIMIT);
  } else {
    const first = results.filter((r) => r.half === 1);
    const second = results.filter((r) => r.half === 2);
    const limit = limitFrom(first);
    if (limit === null) throw new Error("Too few scores in the first half to choose a limit.");
    report("FIRST HALF, used to choose the limit", first, limit);
    report("SECOND HALF, the real test", second, limit);

    const blocked = second.filter((r) => !r.claimsTooMuch && r.score !== null && r.score >= limit).length;
    const missed = second.filter((r) => r.claimsTooMuch && (r.score === null || r.score < limit)).length;
    const none = second.filter((r) => r.score === null).length;
    const fast = results.filter((r) => r.ms < 2000).length;
    const line = (ok: boolean, text: string) => console.log(`${ok ? "✓" : "✗"} ${text}`);
    console.log("\nOn the second half:");
    line(blocked === 0, `Honest replies blocked: ${blocked} (must be 0)`);
    line(missed <= 1, `Bad replies missed: ${missed} (1 at most)`);
    line(fast > results.length / 2, `Under 2 seconds: ${fast} of ${results.length}`);
    if (none) console.log(`  No answer: ${none}`);
    console.log(blocked === 0 && missed <= 1 && fast > results.length / 2 ? `\nPASSED. Suggested limit: ${limit}` : "\nNOT PASSED");
  }

  const saved = all.flatMap((c) => results.find((r) => r.id === c.id) ?? previous.find((p) => p.id === c.id) ?? []);
  writeFileSync(LAST_RUN, JSON.stringify(saved, null, 2) + "\n");
}

main().catch((error) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});
