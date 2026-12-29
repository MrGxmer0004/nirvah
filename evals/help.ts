// Tests for the helper's link. Everything stays in memory: no key, no network, no credits.
//   npx tsx evals/help.ts
import assert from "node:assert/strict";
import test from "node:test";
import { GET as result } from "../src/app/api/help/[helpCode]/answer/route";
import { GET as open, POST as answer } from "../src/app/api/help/[helpCode]/route";
import { POST as make } from "../src/app/api/help/route";
import { tryHelpLink } from "../src/lib/helpClient";
import { database } from "../src/lib/store";
import { applyToStep, canGetLink, confirmedFacts, newTask, taskState, textToSend, updateStep, type SavedStep, type SavedTask } from "../src/lib/tasks";
import type { Understood } from "../src/lib/types";

for (const name of Object.keys(process.env)) {
  if (/(UPSTASH_REDIS_REST|KV_REST_API)_URL$/.test(name)) throw new Error("Redis keys are set. Run this without --env-file.");
}

const HOUR = 60 * 60 * 1000;
const TEXT = "Papa bahar hain. Kya kal medical se Mummy ki dawai le aaogi?";
const realNow = Date.now;
async function later<T>(ms: number, run: () => Promise<T>): Promise<T> {
  Date.now = () => realNow() + ms;
  try { return await run(); } finally { Date.now = realNow; }
}

let visitor = 0;
const from = (address: string, body: unknown) =>
  make(new Request("http://test/", { method: "POST", body: JSON.stringify(body), headers: { "x-real-ip": address } }));
const at = (helpCode: string) => ({ params: Promise.resolve({ helpCode }) });
const say = (helpCode: string, body: unknown) => answer(new Request("http://test/", { method: "POST", body: JSON.stringify(body) }), at(helpCode));
const page = (helpCode: string) => open(new Request("http://test/"), at(helpCode));
const seen = (helpCode: string, helpKey?: string) => result(new Request("http://test/", { headers: helpKey ? { "x-help-key": helpKey } : {} }), at(helpCode));

async function read<T = Record<string, unknown>>(response: Response, expected = 200): Promise<T> {
  const body = await response.json();
  assert.equal(response.status, expected, JSON.stringify(body));
  assert.equal(expected === 400 || response.headers.get("cache-control") === "no-store", true);
  return body as T;
}
const link = async (body: object = { owner: "Asha", text: TEXT }) =>
  read<{ helpCode: string; helpKey: string }>(await from(`10.0.0.${++visitor}`, body));

test("the normal way: a yes with a few words reaches the user", async () => {
  const { helpCode, helpKey } = await link();
  assert.match(helpCode, /^[\w-]{24}$/);
  assert.match(helpKey, /^[\w-]{43}$/);
  assert.deepEqual(await read(await page(helpCode)), { owner: "Asha", text: TEXT, answer: null });
  assert.deepEqual(await read(await seen(helpCode, helpKey)), { answer: null, note: "" });
  assert.deepEqual(await read(await say(helpCode, { answer: "yes", note: " Shaam ko " })), { owner: "Asha", text: TEXT, answer: "yes" });
  assert.deepEqual(await read(await seen(helpCode, helpKey)), { answer: "yes", note: "Shaam ko" });
});

test("the key is only saved as a hash, and the helper never gets more than three fields", async () => {
  const { helpCode, helpKey } = await link();
  await say(helpCode, { answer: "no", note: "Secret note" });
  const saved = (await database().get(`nirvah:help:${helpCode}`)) ?? "";
  assert.ok(saved.includes("keyHash") && !saved.includes(helpKey));
  assert.deepEqual(Object.keys(await read(await page(helpCode))), ["owner", "text", "answer"]);
});

test("a wrong key, no key, an unknown code and an ended link all look the same", async () => {
  const { helpCode, helpKey } = await link();
  const other = await link();
  const errors = [
    await read(await seen(helpCode, other.helpKey), 404), await read(await seen(helpCode), 404), await read(await seen("a".repeat(24), helpKey), 404),
    await read(await page("a".repeat(24)), 404), await read(await page("../x"), 404), await read(await say("a".repeat(24), { answer: "yes" }), 404),
    await later(30 * 24 * HOUR + 1000, async () => read(await page(helpCode), 404)),
    await later(30 * 24 * HOUR + 1000, async () => read(await seen(helpCode, helpKey), 404)),
  ];
  assert.equal(new Set(errors.map((error) => JSON.stringify(error))).size, 1);
});

test("too long, empty or strange input is refused", async () => {
  for (const body of [null, {}, { owner: "", text: TEXT }, { owner: "a".repeat(41), text: TEXT }, { owner: "Asha", text: " " }, { owner: "Asha", text: "a".repeat(501) }, { owner: 5, text: TEXT }, { owner: "Asha", text: ["x"] }]) {
    await read(await from("10.1.0.1", body), 400);
  }
  await link({ owner: "a".repeat(40), text: "a".repeat(500) });
  const { helpCode, helpKey } = await link();
  for (const body of [null, {}, { answer: "maybe" }, { answer: "yes", note: "a".repeat(201) }, { answer: "yes", note: 5 }]) await read(await say(helpCode, body), 400);
  assert.deepEqual(await read(await seen(helpCode, helpKey)), { answer: null, note: "" });
  await read(await say(helpCode, { answer: "yes", note: "a".repeat(200) }));
});

test("yes twice changes nothing, and an answer can change for 24 hours", async () => {
  const { helpCode, helpKey } = await link();
  await read(await say(helpCode, { answer: "yes" }));
  const once = await database().get(`nirvah:help:${helpCode}`);
  await later(HOUR, async () => read(await say(helpCode, { answer: "yes" })));
  assert.equal(await database().get(`nirvah:help:${helpCode}`), once);
  await read(await say(helpCode, { answer: "yes", note: "Shaam ko" }));
  await read(await say(helpCode, { answer: "yes" }));
  assert.equal((await read<{ note: string }>(await seen(helpCode, helpKey))).note, "Shaam ko");
  await later(23 * HOUR, async () => read(await say(helpCode, { answer: "no", note: "Bimar hoon" })));
  assert.deepEqual(await read(await seen(helpCode, helpKey)), { answer: "no", note: "Bimar hoon" });
  // The 24 hours start with the first answer.
  await later(25 * HOUR, async () => {
    await read(await say(helpCode, { answer: "yes" }), 409);
    await read(await say(helpCode, { answer: "no", note: "Bimar hoon" }));
  });
  assert.equal((await read<{ answer: string }>(await seen(helpCode, helpKey))).answer, "no");
});

test("a first answer may still come after days, and an answer never makes the link live longer", async () => {
  const { helpCode } = await link();
  await later(20 * 24 * HOUR, async () => read(await say(helpCode, { answer: "yes" })));
  await later(30 * 24 * HOUR + 1000, async () => read(await page(helpCode), 404));
});

test("20 new links a day from one connection", async () => {
  for (let i = 0; i < 20; i++) await read(await from("10.2.0.1", { owner: "Asha", text: TEXT }));
  await read(await from("10.2.0.1", { owner: "Asha", text: TEXT }), 429);
  await read(await from("10.2.0.2", { owner: "Asha", text: TEXT }));
  await later(24 * HOUR, async () => read(await from("10.2.0.1", { owner: "Asha", text: TEXT })));
});

// ---- The link in the task ----

const HELP = { url: "https://nirvah.test/h/abc", helpCode: "abc", helpKey: "secret-key" };
const understood: Understood = {
  hasRequest: true, askedBy: { name: "Mummy", relation: "parent" }, summary: "Bring medicines", dueSpoken: null, blocker: null,
  steps: [{ purpose: "main", to: "Priya", text: TEXT }],
};
const walk = (task: SavedTask, ...actions: Parameters<typeof updateStep>[2][]) =>
  actions.reduce((current, action) => updateStep(current, current.steps[0].id, action), task);
const sentTask = () => walk(newTask("", understood), { type: "approve" }, { type: "linked", help: HELP }, { type: "sent" });

test("the link goes at the end of the message, and never shows the key", () => {
  const [step] = sentTask().steps;
  assert.equal(textToSend(step), `${TEXT}\n\nReply here: ${HELP.url}`);
  assert.equal(step.text, TEXT);
  assert.ok(!textToSend(step).includes(HELP.helpKey));
});

test("no link can be made: the message goes out without it", async () => {
  const realFetch = globalThis.fetch;
  try {
    Object.assign(globalThis, { location: { origin: "https://nirvah.test" } });
    globalThis.fetch = async () => { throw new Error("offline"); };
    assert.equal(await tryHelpLink("Asha", TEXT), null);
    globalThis.fetch = async () => Response.json({ error: "That's 20 links today." }, { status: 429 });
    assert.equal(await tryHelpLink("Asha", TEXT), null);
    globalThis.fetch = () => new Promise(() => {});
    const start = performance.now();
    assert.equal(await tryHelpLink("Asha", TEXT), null);
    assert.ok(performance.now() - start < 3000);
    globalThis.fetch = async () => assert.fail("nothing may leave the phone");
    assert.equal(await tryHelpLink("", TEXT), null);
    assert.equal(await tryHelpLink("Asha", "a".repeat(501)), null);
    globalThis.fetch = async () => Response.json({ helpCode: "abc", helpKey: "secret-key" });
    assert.deepEqual(await tryHelpLink("Asha", TEXT), HELP);
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(textToSend({ text: TEXT }), TEXT);
});

test("a yes and a no do the same as the buttons, with the helper's words", () => {
  for (const [answer, button] of [["yes", "said_yes"], ["no", "cannot"]] as const) {
    const byLink = walk(sentTask(), { type: "helper_answered", answer, note: "Shaam ko" });
    const byHand = walk(sentTask(), { type: button });
    assert.equal(byLink.steps[0].state, byHand.steps[0].state);
    assert.equal(taskState(byLink), taskState(byHand));
    assert.equal(byLink.steps[0].help?.note, "Shaam ko");
  }
});

test("a yes means they agreed, never that it is done", () => {
  const task = walk(sentTask(), { type: "helper_answered", answer: "yes", note: "Ho gaya" });
  assert.equal(task.closedAt, null);
  assert.ok(!task.doneByUser);
  assert.deepEqual(confirmedFacts(task), ["Asked for: Bring medicines", `Confirmed: Priya said yes to "${TEXT}"`]);
  assert.equal(taskState({ ...task, askId: "ask" }), "arranged");
});

test("a changed mind reaches the task, the same answer changes nothing, and a closed task stays closed", () => {
  const yes = walk(sentTask(), { type: "helper_answered", answer: "yes", note: "" });
  assert.equal(taskState(walk(yes, { type: "helper_answered", answer: "no", note: "Bimar hoon" })), "stuck");
  // "Priya said yes" must not be told to anyone after that.
  assert.equal(walk({ ...yes, replyText: "Priya maan gayi." }, { type: "helper_answered", answer: "no", note: "" }).replyText, null);
  const [step] = yes.steps;
  assert.equal(applyToStep(step, { type: "helper_answered", answer: "yes", note: "" }), step);
  const closed = { ...yes, closedAt: "2026-12-28T10:00:00.000Z" };
  assert.equal(walk(closed, { type: "helper_answered", answer: "no", note: "" }), closed);
});

test("an answer that comes before the user says Sent still counts", () => {
  const approved = walk(newTask("", understood), { type: "approve" }, { type: "linked", help: HELP });
  assert.equal(walk(approved, { type: "helper_answered", answer: "yes", note: "" }).steps[0].state, "confirmed");
});

test("a changed message or another helper needs a new link", () => {
  const approved = walk(newTask("", understood), { type: "approve" }, { type: "linked", help: HELP });
  const declined = walk(sentTask(), { type: "cannot" });
  for (const task of [approved, declined]) {
    const [step] = walk(task, { type: "edit", to: "Riya", phone: "", text: "Riya, kya tum la sakti ho?" }).steps;
    assert.equal(step.state, "draft");
    assert.equal(step.help, undefined);
    assert.equal(applyToStep(step, { type: "helper_answered", answer: "yes", note: "" }), step);
  }
});

test("tasks saved before links existed still work, by hand too", () => {
  const old = walk(newTask("", understood), { type: "approve" }, { type: "sent" });
  const [step]: SavedStep[] = JSON.parse(JSON.stringify(old.steps));
  assert.equal(textToSend(step), TEXT);
  assert.equal(applyToStep(step, { type: "helper_answered", answer: "yes", note: "" }), step);
  assert.equal(applyToStep(step, { type: "said_yes" }).state, "confirmed");
  assert.equal(walk(sentTask(), { type: "said_yes" }).steps[0].state, "confirmed");
});

test("no link for a message that only tells or reminds, or for a sensitive task", () => {
  assert.equal(canGetLink({ understood }), true);
  assert.equal(canGetLink({ understood: { ...understood, tell: "told" } }), false);
  assert.equal(canGetLink({ understood: { ...understood, tell: "reminded" } }), false);
  assert.equal(canGetLink({ understood: { ...understood, sensitive: true } }), false);
});
