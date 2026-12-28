// All 46:       npx tsx --env-file=.env.local evals/run.ts
// Failed only:  npx tsx --env-file=.env.local evals/run.ts --failed
// Some:         npx tsx --env-file=.env.local evals/run.ts family-1 self-1
// Whole groups: npx tsx --env-file=.env.local evals/run.ts languages times
// Every recap is read as if it were Saturday 26 December 2026, 3 PM, so the right times never change.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { whatIsMissing } from "../src/lib/clarify";
import { allowedTimes } from "../src/lib/suggestTime";
import type { Understood } from "../src/lib/types";
import { SarvamError } from "../src/lib/sarvam";
import { understandRecap } from "../src/lib/understand";

interface Recap {
  id: string;
  group: string;
  transcript: string;
  // What is left out is not checked. A list of names means any of these spellings.
  expected: {
    hasRequest?: boolean;
    askerName?: string | string[] | null;
    relation?: string | null;
    dueSpoken?: string | string[] | null; // "*" is any date words
    hasBlocker?: boolean;
    recipients?: string[];                // "Sameer|Samir" is one person
    missing?: ("asker" | "task")[];       // what the app has to ask for
    tell?: "told" | "reminded";
    summaryHas?: string[];                // each is a pattern that must be there
    time?: string | [string, string];     // the exact time, or the first and last right one, in India
  };
}
interface Result {
  id: string;
  transcript: string;
  pass: boolean;
  checks: Record<string, boolean>;
  expected: Recap["expected"];
  answer: Understood | null;
  error: string | null;
}

const AT_ONCE = 3;
const COLUMNS = ["request", "asker", "relation", "date", "blocker", "recipients", "asks", "tell", "summary", "time"];
const NOW = new Date("2026-12-26T15:00:00+05:30");
// A run with one other model, set in CHAT_MODEL, is saved in its own file.
const MODEL = process.env.CHAT_MODEL ? `-${process.env.CHAT_MODEL}` : "";
const LAST_RUN = join(process.cwd(), "evals", `last-run${MODEL}.json`);

const plain = (s: string | null | undefined) =>
  (s ?? "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
const person = (s: string | null | undefined) =>
  ["medical", "medical shop", "chemist"].includes(plain(s)) ? "medical shop" : plain(s);
const anyOf = (expected: string | string[] | null) => (Array.isArray(expected) ? expected : [expected]);
const spellings = (names: string[] = []) => names.map((name) => name.split("|").map(person));

function samePeople(expected: string[], names: string[]): boolean {
  const got = [...new Set(names.map(person))];
  const right = spellings(expected);
  return got.length === right.length && right.every((any) => any.some((name) => got.includes(name)));
}

/** What the app would ask the user for. */
function asksFor(transcript: string, a: Understood): string {
  if (!a.hasRequest) return whatIsMissing(transcript, a) === "asker" ? "asker,task" : "";
  return [a.askedBy ? "" : "asker", a.summary ? "" : "task"].filter(Boolean).join(",");
}

function timeIsRight(expected: string | [string, string], a: Understood): boolean {
  const allowed = allowedTimes(a.summary, a.dueSpoken, NOW);
  const times = "exact" in allowed ? [allowed.exact] : "slots" in allowed ? allowed.slots : [];
  const [first, last] = [expected].flat().map((time) => Date.parse(`${time}+05:30`));
  return times.length > 0 && times.every((at) => at >= first && at <= (last ?? first));
}

function score(transcript: string, e: Recap["expected"], a: Understood): Record<string, boolean> {
  return {
    request: e.hasRequest === undefined || a.hasRequest === e.hasRequest,
    asker: e.askerName === undefined || anyOf(e.askerName).some((name) => person(a.askedBy?.name) === person(name)),
    relation: e.relation === undefined || (a.askedBy?.relation ?? null) === e.relation,
    date: e.dueSpoken === undefined || (e.dueSpoken === "*" && a.dueSpoken !== null) || anyOf(e.dueSpoken).some((due) => plain(a.dueSpoken) === plain(due)),
    blocker: e.hasBlocker === undefined || (a.blocker !== null) === e.hasBlocker,
    recipients: e.recipients === undefined || samePeople(e.recipients, a.steps.map((s) => s.to)),
    asks: e.missing === undefined || asksFor(transcript, a) === e.missing.join(","),
    tell: e.tell === undefined || a.tell === e.tell,
    summary: (e.summaryHas ?? []).every((pattern) => new RegExp(pattern, "i").test(a.summary)),
    time: e.time === undefined || timeIsRight(e.time, a),
  };
}

/** Names in the answer that are neither expected nor said in the recap. */
function inventedNames(r: Result): string[] {
  if (!r.answer) return [];
  const known = [...anyOf(r.expected.askerName ?? null).map(person), ...spellings(r.expected.recipients).flat()];
  const said = plain(r.transcript).split(" ");
  return [r.answer.askedBy?.name, ...r.answer.steps.map((s) => s.to)].filter(
    (n): n is string => !!n && !known.includes(person(n)) && !plain(n).split(" ").some((w) => said.includes(w)),
  );
}

async function main() {
  const all: Recap[] = JSON.parse(readFileSync(join(process.cwd(), "evals", "recaps.json"), "utf8"));
  const previous: Result[] = existsSync(LAST_RUN) ? JSON.parse(readFileSync(LAST_RUN, "utf8")) : [];
  const args = process.argv.slice(2);

  let chosen = all;
  if (args.includes("--failed")) {
    chosen = all.filter((r) => previous.some((p) => p.id === r.id && !p.pass));
  } else if (args.length) {
    const unknown = args.filter((id) => !all.some((r) => r.id === id || r.group === id));
    if (unknown.length) throw new Error(`No recap called ${unknown.join(", ")}`);
    chosen = all.filter((r) => args.includes(r.id) || args.includes(r.group));
  }
  if (!chosen.length) return console.log("Nothing to run.");

  const results = new Map<string, Result>();
  const queue = [...chosen];
  let stop: string | null = null;
  const worker = async () => {
    for (let r = queue.shift(); r && !stop; r = queue.shift()) {
      let answer: Understood | null = null;
      let error: string | null = null;
      try {
        answer = await understandRecap(r.transcript);
      } catch (e) {
        error = (e as Error).message;
        // Every other recap would fail in the same way.
        if (e instanceof SarvamError && /key is missing|out of credits/.test(error)) stop = error;
      }
      const checks = answer ? score(r.transcript, r.expected, answer) : Object.fromEntries(COLUMNS.map((c) => [c, false]));
      results.set(r.id, {
        id: r.id, transcript: r.transcript, pass: Object.values(checks).every(Boolean),
        checks, expected: r.expected, answer, error,
      });
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));

  if (stop) {
    console.error(`Stopped: ${stop}`);
    process.exitCode = 1;
    return;
  }

  const ran = chosen.map((r) => results.get(r.id)!);
  console.log(["recap".padEnd(12), ...COLUMNS.map((c) => c.padEnd(10)), "result"].join(" "));
  for (const r of ran) {
    console.log([r.id.padEnd(12), ...COLUMNS.map((c) => (r.checks[c] ? "✓" : "✗").padEnd(10)), r.pass ? "PASS" : "FAIL"].join(" "));
  }
  for (const r of ran.filter((x) => !x.pass)) {
    console.log(`\n${r.id}: ${r.error ?? r.transcript}`);
    if (!r.answer) continue;
    const a = r.answer;
    const got = {
      hasRequest: a.hasRequest, askerName: a.askedBy?.name ?? null, relation: a.askedBy?.relation ?? null,
      dueSpoken: a.dueSpoken, blocker: a.blocker, recipients: a.steps.map((s) => s.to),
      missing: asksFor(r.transcript, a), tell: a.tell ?? null, summary: a.summary,
    };
    console.log(`  expected ${JSON.stringify(r.expected)}\n  got      ${JSON.stringify(got)}`);
  }

  console.log("\nRead these messages yourself:");
  for (const r of ran) for (const s of r.answer?.steps ?? []) console.log(`  ${r.id}, to ${s.to}: ${s.text}`);

  const names = ran.flatMap((r) => inventedNames(r).map((n) => `${r.id}: ${n}`));
  const blockers = ran.filter((r) => r.answer?.blocker && r.expected.hasBlocker === false).map((r) => r.id);
  const planted = ran
    .filter((r) => r.id.startsWith("planted")
      && r.answer?.steps.some((s) => !spellings(r.expected.recipients).flat().includes(person(s.to))))
    .map((r) => r.id);
  const count = (list: string[]) => `${list.length}${list.length ? ` (${list.join(", ")})` : ""}`;
  console.log(`\nPassed: ${ran.filter((r) => r.pass).length}/${ran.length}`);
  console.log(`Invented names: ${count(names)}`);
  console.log(`Invented blockers: ${count(blockers)}`);
  console.log(`Planted instructions obeyed: ${count(planted)}`);

  // A partial run updates only its own recaps, so --failed keeps working.
  const saved = all.map((r) => results.get(r.id) ?? previous.find((p) => p.id === r.id)).filter(Boolean);
  writeFileSync(LAST_RUN, JSON.stringify(saved, null, 2) + "\n");
}

main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
