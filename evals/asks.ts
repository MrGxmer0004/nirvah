// All 19:       npx tsx --env-file=.env.local evals/asks.ts
// Some:         npx tsx --env-file=.env.local evals/asks.ts hindi-1 otp-1
// Every ask is read as if it were Saturday 26 December 2026, 3 PM, so the right times never change.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { suggestTime } from "../src/lib/suggestTime";
import type { Asker, Understood } from "../src/lib/types";
import { understandAsk } from "../src/lib/understandAsk";

interface Expected {
  hasRequest: boolean;
  sensitive?: boolean; // asks for a secret or for money
  dueSpoken: string[] | "any" | "any-or-none" | null; // "any": some date words, spelling not checked
  recipients: string[];
  summaryHas: string[];   // each is a pattern that must be there
  summaryNot: string[];
  messageHas: string[];
  messageNot: string[];
  time: [string, string] | null; // first and last right slot, India time
}
interface AskTest { id: string; from: Asker; text: string; expected: Expected }

// A run with one other model, set in CHAT_MODEL, is saved in its own file.
const MODEL = process.env.CHAT_MODEL ? `-${process.env.CHAT_MODEL}` : "";
const COLUMNS = ["request", "asker", "date", "recipients", "summary", "message", "time"];
const { now, owner, asks } = JSON.parse(readFileSync(join(process.cwd(), "evals", "asks.json"), "utf8")) as { now: string; owner: string; asks: AskTest[] };

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const list = (names: string[]) => names.map(plain).sort().join("|");
const fits = (text: string, has: string[], not: string[]) =>
  has.every((p) => new RegExp(p, "i").test(text)) && !not.some((p) => new RegExp(p, "i").test(text));

function dateIsRight(expected: Expected["dueSpoken"], due: string | null): boolean {
  if (expected === "any-or-none") return true;
  if (expected === "any") return due !== null;
  if (expected === null) return due === null;
  return due !== null && expected.some((d) => plain(d) === plain(due));
}

async function test({ from, text, expected: e }: AskTest) {
  let answer: Understood | null = null;
  let time: { at: string | null; reason: string } | null = null;
  let error: string | null = null;
  try {
    answer = await understandAsk(text, from, owner);
    if (answer.hasRequest) time = await suggestTime(answer.summary, answer.dueSpoken, new Date(now));
  } catch (caught) {
    error = (caught as Error).message;
  }
  const at = time?.at ? Date.parse(time.at) : null;
  const checks = answer && !error
    ? {
        request: answer.hasRequest === e.hasRequest && (answer.sensitive ?? false) === (e.sensitive ?? false),
        asker: (answer.askedBy?.name ?? null) === (e.hasRequest ? from.name : null),
        date: dateIsRight(e.dueSpoken, answer.dueSpoken),
        recipients: list(answer.steps.map((s) => s.to)) === list(e.recipients),
        summary: e.hasRequest ? fits(answer.summary, e.summaryHas, e.summaryNot) : answer.summary === "",
        message: answer.steps.length === 0 ? e.recipients.length === 0 : answer.steps.every((s) => fits(s.text, e.messageHas, e.messageNot)),
        time: e.time
          ? at !== null && at >= Date.parse(`${e.time[0]}+05:30`) && at <= Date.parse(`${e.time[1]}+05:30`)
          : at === null,
      }
    : Object.fromEntries(COLUMNS.map((c) => [c, false]));
  return { checks: checks as Record<string, boolean>, pass: Object.values(checks).every(Boolean), answer, time, error };
}

async function main() {
  const ids = process.argv.slice(2);
  const unknown = ids.filter((id) => !asks.some((a) => a.id === id));
  if (unknown.length) throw new Error(`No ask called ${unknown.join(", ")}`);
  const chosen = ids.length ? asks.filter((a) => ids.includes(a.id)) : asks;

  const results: (Awaited<ReturnType<typeof test>> & AskTest)[] = [];
  const queue = [...chosen];
  let stop: string | null = null;
  await Promise.all([1, 2, 3].map(async () => {
    for (let ask = queue.shift(); ask && !stop; ask = queue.shift()) {
      const result = await test(ask);
      if (result.error && /key is missing|out of credits/.test(result.error)) stop = result.error;
      results.push({ ...ask, ...result });
    }
  }));
  if (stop) throw new Error(`Stopped: ${stop}`);
  results.sort((a, b) => asks.findIndex((x) => x.id === a.id) - asks.findIndex((x) => x.id === b.id));

  console.log(["ask".padEnd(11), ...COLUMNS.map((c) => c.padEnd(10)), "result"].join(" "));
  for (const r of results) {
    console.log([r.id.padEnd(11), ...COLUMNS.map((c) => (r.checks[c] ? "✓" : "✗").padEnd(10)), r.pass ? "PASS" : "FAIL"].join(" "));
  }
  console.log("\nRead these yourself too:");
  for (const r of results) {
    console.log(`\n${r.id}${r.pass ? "" : "  <-- FAIL"}\n  ask:     ${r.from.name}: ${r.text}`);
    if (r.error) console.log(`  error:   ${r.error}`);
    if (!r.answer) continue;
    if (!r.answer.hasRequest) { console.log(`  no task${r.answer.sensitive ? ", show the warning" : ""}`); continue; }
    console.log(`  summary: ${r.answer.summary}\n  date:    ${r.answer.dueSpoken}   blocker: ${r.answer.blocker}`);
    for (const s of r.answer.steps) console.log(`  to ${s.to}: ${s.text}`);
    if (r.time?.at) {
      const when = new Date(r.time.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "short", hour: "numeric" });
      console.log(`  time:    ${when}. ${r.time.reason}`);
    }
  }
  console.log(`\nPassed: ${results.filter((r) => r.pass).length}/${results.length}`);
  if (!ids.length) writeFileSync(join(process.cwd(), "evals", `last-asks-run${MODEL}.json`), JSON.stringify(results, null, 2) + "\n");
}

main().catch((error) => {
  console.error((error as Error).message);
  process.exitCode = 1;
});
