// Does the backup model step in when it should? Uses a pretend Sarvam: no key and no credits.
//   npx tsx evals/backup-check.ts
import assert from "node:assert/strict";
import { understandRecap } from "../src/lib/understand";

process.env.SARVAM_API_KEY = "not-a-real-key";
delete process.env.CHAT_MODEL;
console.error = console.warn = () => {}; // the failures are on purpose
const logs: string[] = [];
console.info = (...parts: unknown[]) => void logs.push(parts.join(" "));

const RECAP = "Papa ne bola Neha ko meter reading bhej dena kal tak";
const TASK = {
  hasRequest: true, askedBy: { name: "Papa", relation: "parent" }, summary: "Send Neha the meter reading by tomorrow",
  dueSpoken: "kal tak", blocker: null, tell: null, mentioned: [], steps: [{ purpose: "main", to: "Neha", text: "Kal tak meter reading dekh lena?" }],
};
type Answer = object | string | number | "timeout" | "offline";

let asked: string[] = [];
let clock = Date.now();
Date.now = () => clock;

/** Gives each model its answers in turn, and then repeats the last one. */
async function recap(answers: { main: Answer[]; backup: Answer[] }, wait = 60_000) {
  asked = [];
  clock += wait; // long enough for an earlier failure to be forgotten
  const turn = { main: 0, backup: 0 };
  globalThis.fetch = async (_url, options) => {
    const { model } = JSON.parse(String(options?.body));
    const who = model === "sarvam-105b" ? "main" : "backup";
    asked.push(model);
    const answer = answers[who][Math.min(turn[who]++, answers[who].length - 1)];
    if (answer === "timeout") throw Object.assign(new Error("slow"), { name: "TimeoutError" });
    if (answer === "offline") throw new TypeError("fetch failed");
    if (typeof answer === "number") return new Response("{}", { status: answer });
    const content = typeof answer === "string" ? answer : JSON.stringify(answer);
    return Response.json({ choices: [{ finish_reason: "stop", message: { content } }] });
  };
  return understandRecap(RECAP);
}
const MAIN = "sarvam-105b";
const BACKUP = "glm5.3-flash";

async function main() {
  assert.equal((await recap({ main: [TASK], backup: [500] })).askedBy?.name, "Papa");
  assert.deepEqual(asked, [MAIN]);
  assert.deepEqual(logs, [`Answered by ${MAIN}.`]);
  console.log("✓ 105B works: the backup is not asked");

  for (const [name, failure] of [["times out", "timeout"], ["is empty", ""], ["is unreadable", "not JSON"], ["answers 429", 429], ["answers 500", 500], ["can't be reached", "offline"]] as [string, Answer][]) {
    logs.length = 0;
    assert.equal((await recap({ main: [failure], backup: [TASK] })).steps[0]?.to, "Neha");
    assert.deepEqual(asked, [MAIN, BACKUP]);
    assert.deepEqual(logs, [`Answered by ${BACKUP}.`]);
    console.log(`✓ 105B ${name}: the backup answers`);
  }

  await assert.rejects(recap({ main: ["timeout"], backup: ["timeout"] }), /Try again in a minute/);
  assert.deepEqual(asked, [MAIN, BACKUP]);
  console.log("✓ both fail: two calls, and a clear message");

  for (const [status, message] of [[401, /key/], [402, /credits/], [400, /did not accept/]] as [number, RegExp][]) {
    await assert.rejects(recap({ main: [status], backup: [TASK] }), message);
    assert.deepEqual(asked, [MAIN]);
  }
  console.log("✓ wrong key, no credits or a bad request: the backup is not asked");

  await recap({ main: ["timeout"], backup: [TASK] });
  await recap({ main: [TASK], backup: [TASK] }, 10_000);
  assert.deepEqual(asked, [BACKUP]);
  await recap({ main: [TASK], backup: [TASK] }, 31_000);
  assert.deepEqual(asked, [MAIN]);
  console.log("✓ after a failure the backup goes first for 30 seconds, then 105B again");

  const invented = { ...TASK, steps: [{ purpose: "main", to: "Kainat", text: "Kya kal tak bhej doge?" }] };
  assert.ok((await recap({ main: ["timeout"], backup: [invented] })).steps.every((step) => step.to !== "Kainat"));
  assert.ok(asked.length <= 3);
  console.log("✓ our own checks also run on the backup's answer, with three calls at most");

  const gendered = { ...TASK, steps: [{ purpose: "main", to: "Neha", text: "Main kal karunga" }] };
  await recap({ main: ["timeout"], backup: [gendered] });
  assert.deepEqual(asked, [MAIN, BACKUP, BACKUP]);
  console.log("✓ the retry for a broken rule still works: three calls, not four");
}

main().catch((error) => {
  console.log(error);
  process.exitCode = 1;
});
