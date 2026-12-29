import assert from "node:assert/strict";
import type { CallResult, CallStatus } from "../src/lib/calls";
import { addCallResult, canCall, confirmedFacts, newTask, taskState, type SavedTask, type TaskCall } from "../src/lib/tasks";
import type { Understood } from "../src/lib/types";

// What the answer of a call does to a task, and when the button is hidden. Calls nobody and uses no credits.
// npx tsx voice-test/call-task-check.ts

const UNDERSTOOD: Understood = {
  hasRequest: true, askedBy: { name: "Mummy", relation: "parent" }, summary: "Fix the kitchen tap", dueSpoken: null, blocker: null, steps: [],
};
const YES: CallResult = { outcome: "yes", agreedTime: "Tuesday 11 AM", price: "₹300", note: "", needsUser: false };

const task = (change: Partial<Understood> = {}, transcript = "Mummy asked me to get the kitchen tap fixed") =>
  newTask(transcript, { ...UNDERSTOOD, ...change });
const started: TaskCall = {
  id: "call-1", contactName: "Ramesh", phone: "+919800000001", maxPrice: 500, startedAt: "2026-12-28T10:00:00.000Z", status: "calling", result: null,
  asked: { task: "Fix the kitchen tap", area: "Lanka", preferredTime: "Tuesday 11 AM" },
};
const calling = (base = task()): SavedTask => ({ ...base, call: started });
const ended = (result: CallResult | null, status: CallStatus = "finished"): TaskCall => ({ ...started, status, result });
const texts = ({ steps }: SavedTask) => steps.map(({ to, text, state }) => [to, text, state]);
const AGREED = ["Ramesh", "Fix the kitchen tap, Tuesday 11 AM, ₹300", "confirmed"];

// A yes within the limit is a confirmed step, and only says that they agreed.
const yes = addCallResult(calling(), ended(YES));
assert.deepEqual(texts(yes), [AGREED]);
assert.deepEqual(confirmedFacts(yes)[1], 'Confirmed: Ramesh said yes to "Fix the kitchen tap, Tuesday 11 AM, ₹300"');
assert.ok(!yes.doneByUser && !yes.closedAt);
assert.deepEqual(texts(addCallResult(calling(), ended({ ...YES, price: "₹500" }))).length, 1, "exactly the limit is allowed");

// A card for the same person that was not sent becomes that step. Other cards stay as they are.
const two = task({ steps: [{ purpose: "main", to: "ramesh ", text: "Can you come?" }, { purpose: "main", to: "Riya", text: "Be at home?" }] });
const turned = addCallResult(calling(two), ended(YES));
assert.deepEqual(texts(turned), [AGREED, ["Riya", "Be at home?", "draft"]]);
assert.equal(turned.steps[0].id, two.steps[0].id);
assert.equal(taskState(turned), "waiting");
// One that was sent stays, and the call is added.
const sent: SavedTask = { ...two, steps: two.steps.map((step) => ({ ...step, state: "sent" })) };
assert.deepEqual(texts(addCallResult(calling(sent), ended(YES))), [["ramesh ", "Can you come?", "sent"], ["Riya", "Be at home?", "sent"], AGREED]);

// They need the user for something: agreed all the same, and the note is kept to show.
const needs = addCallResult(calling(), ended({ ...YES, needsUser: true, note: "They need the full address." }));
assert.deepEqual(texts(needs), [AGREED]);
assert.deepEqual([needs.call?.result?.needsUser, needs.call?.result?.note], [true, "They need the full address."]);

// Above the limit, or without a clear price or time: the user decides.
for (const change of [{ price: "₹1,500" }, { price: "₹300 to visit, ₹900 for parts" }, { price: "200 visit charge only" }, { price: "visit 200, total 500 approx" }, { price: "" }, { price: "will tell later" }, { agreedTime: "" }]) {
  const after = addCallResult(calling(), ended({ ...YES, ...change }));
  assert.deepEqual([after.steps.length, after.call?.status], [0, "finished"], JSON.stringify(change));
}

// No, unclear, busy, no answer and failed: no step, but the result is kept to show.
for (const outcome of ["no", "unclear"] as const) {
  const after = addCallResult(calling(), ended({ ...YES, outcome }));
  assert.deepEqual([after.steps.length, after.call?.result?.outcome], [0, outcome]);
}
for (const status of ["busy", "no_answer", "failed"] as const) {
  const after = addCallResult(calling(), ended(null, status));
  assert.deepEqual([after.steps.length, after.call?.status], [0, status]);
}

// The same result twice, a later one, and one of another call change nothing.
assert.equal(addCallResult(yes, ended(YES)), yes);
assert.equal(addCallResult(yes, ended({ ...YES, outcome: "no" })), yes);
const waiting = calling();
assert.equal(addCallResult(waiting, { ...ended(YES), id: "call-2" }), waiting);
assert.equal(addCallResult(waiting, started), waiting);
const never = task();
assert.equal(addCallResult(never, ended(YES)), never);

// A reply made before the call does not know about it.
assert.equal(addCallResult({ ...calling(), replyText: "old", replySpoken: "old" }, ended(YES)).replyText, null);
// A task that was finished during the call gets no new step.
assert.equal(addCallResult({ ...calling(), doneByUser: true }, ended(YES)).steps.length, 0);
assert.equal(addCallResult({ ...calling(), closedAt: "2026-12-28T10:01:00.000Z" }, ended(YES)).steps.length, 0);

// A task saved before calls existed still opens.
const old = JSON.parse(JSON.stringify(task())) as SavedTask;
assert.ok(!("call" in old) && canCall(old));
assert.equal(taskState(old), "needs_approval");

// When the button is hidden.
assert.ok(canCall(task()));
assert.ok(canCall(two));
for (const [why, hidden] of Object.entries({
  sensitive: task({ sensitive: true }),
  tell: task({ tell: "told" }),
  remind: task({ tell: "reminded" }),
  otp: task({}, "Papa asked me to send the OTP"),
  money: task({ summary: "Transfer money to Papa" }),
  bill: task({ summary: "Pay the electricity bill" }),
  closed: { ...task(), closedAt: "2026-12-28T10:00:00.000Z" },
  done: { ...task(), doneByUser: true },
  "ready to tell": yes,
})) assert.ok(!canCall(hidden), why);

console.log("All call and task checks passed.");
