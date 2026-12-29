// Tests for "Find out how", with a pretend agent. No key, no network, no credits.
//   npx tsx evals/guide.ts
import assert from "node:assert/strict";
import test from "node:test";
import { GET as look } from "../src/app/api/guide/[id]/route";
import { POST as start } from "../src/app/api/guide/route";
import { readGuide, siteOf, withoutPeople } from "../src/lib/guide";
import { guideReady } from "../src/lib/guideAgent";
import { canFindOut, newTask } from "../src/lib/tasks";
import type { Understood } from "../src/lib/types";

for (const name of Object.keys(process.env)) {
  if (/(UPSTASH_REDIS_REST|KV_REST_API)_URL$|^COWORK_/.test(name)) throw new Error("Run this without --env-file.");
}

const GOOD = {
  sure: true,
  steps: ["Book a slot online.", "Go to the centre."],
  papers: ["Proof of the new address"],
  where: "An Aadhaar centre",
  sources: [{ title: "UIDAI", link: "https://uidai.gov.in/en/update" }],
};

// ---- The pretend agent ----
let agent: { status: string; output?: unknown; startFails?: number; down?: boolean } = { status: "in_progress" };
let sent: { url: string; body: string; headers: Headers }[] = [];
globalThis.fetch = async (input, init) => {
  const url = String(input);
  assert.ok(url.startsWith("https://chat.sarvamclaw.sarvam.ai/"), url);
  sent.push({ url, body: String(init?.body ?? ""), headers: new Headers(init?.headers) });
  if (agent.down) throw new Error("no connection");
  if (init?.method === "POST") {
    if (agent.startFails) return Response.json({ error: "x" }, { status: agent.startFails });
    return url.endsWith("/conversations") ? Response.json({ id: "sarvam-session" }) : Response.json({ responseId: "sarvam-turn" }, { status: 202 });
  }
  return Response.json(url.endsWith("/status") ? { status: agent.status } : { structuredOutput: agent.output });
};
const set = (on: boolean) => {
  if (on) Object.assign(process.env, { COWORK_API_KEY: "test-key", COWORK_AGENT_ID: "test-agent" });
  else { delete process.env.COWORK_API_KEY; delete process.env.COWORK_AGENT_ID; }
};
const realNow = Date.now;
const later = async <T>(ms: number, run: () => Promise<T>) => {
  Date.now = () => realNow() + ms;
  try { return await run(); } finally { Date.now = realNow; }
};

let visitor = 0;
const ask = (changes: object = {}, from = `10.0.0.${++visitor}`) =>
  start(new Request("http://test/", { method: "POST", headers: { "x-real-ip": from }, body: JSON.stringify({ task: "Change the address on Papa's Aadhaar", names: ["Papa"], language: "en-IN", ...changes }) }));
const view = (id: string) => look(new Request("http://test/"), { params: Promise.resolve({ id }) });
async function read<T = { id: string; status: string; answer: typeof GOOD & { sources: { site: string }[] } }>(response: Response, expected = 200): Promise<T> {
  const body = await response.json();
  assert.equal(response.status, expected, JSON.stringify(body));
  return body as T;
}

test("without the settings there is no button and no question", async () => {
  set(false);
  assert.equal(guideReady(), false);
  await read(await ask(), 503);
  set(true);
  assert.equal(guideReady(), true);
});

test("working, then ready, and Sarvam's own ids stay on the server", async () => {
  agent = { status: "in_progress" };
  sent = [];
  const { id } = await read(await ask());
  assert.match(id, /^[\w-]{24}$/);
  assert.equal(sent[0].headers.get("authorization"), "Bearer test-key");
  assert.equal(sent[0].headers.get("x-panja-origin"), "managed_agents");
  assert.equal(JSON.parse(sent[1].body).stream, false);
  assert.deepEqual(await read(await view(id)), { status: "working" });
  agent = { status: "completed", output: GOOD };
  const done = await read(await view(id));
  assert.equal(done.status, "ready");
  assert.deepEqual(done.answer.steps, GOOD.steps);
  assert.equal(done.answer.sources[0].site, "uidai.gov.in");
  assert.ok(!JSON.stringify(done).includes("sarvam-"));
});

test("only the task and the language go out, without names, numbers or an address", async () => {
  agent = { status: "in_progress" };
  sent = [];
  await read(await ask({ task: "Change Rohan Sharma's gas connection to flat no. 12B, Sector 62, 201309, call 98765 43210 or a@b.co, by 2027", names: ["Rohan Sharma", "Medical shop"], language: "hi-IN" }));
  const { parts } = JSON.parse(sent[1].body).message;
  const { task, language } = JSON.parse(parts[0].text);
  assert.equal(language, "Hindi");
  assert.doesNotMatch(task, /Rohan|Sharma|12B|62|201309|98765|43210|@/);
  assert.match(task, /gas connection/);
  assert.match(task, /2027/);
  assert.equal(withoutPeople("Get rohan's marksheet from the shop", ["Rohan", "Medical shop"]), "Get someone's marksheet from the shop");
  assert.equal(withoutPeople("रोहन की मार्कशीट", ["रोहन"]), "someone की मार्कशीट");
});

test("failed, stopped, an empty answer and one that is never ready", async () => {
  for (const status of ["failed", "stopped", "requires_action"]) {
    const { id } = await read(await ask());
    agent = { status };
    assert.deepEqual(await read(await view(id)), { status: "failed" });
    agent = { status: "in_progress" };
  }
  const { id } = await read(await ask());
  agent = { status: "completed", output: { ...GOOD, steps: [] } };
  assert.deepEqual(await read(await view(id)), { status: "failed" });
  agent = { status: "in_progress" };
  assert.deepEqual(await later(80_000, async () => read(await view(id))), { status: "working" });
  assert.deepEqual(await later(91_000, async () => read(await view(id))), { status: "failed" });
  agent = { status: "in_progress", down: true };
  assert.deepEqual(await read(await view(id)), { status: "working" });
  assert.deepEqual(await later(91_000, async () => read(await view(id))), { status: "failed" });
  await later(25 * 60 * 60 * 1000, async () => read(await view(id), 404));
  await read(await view("a".repeat(24)), 404);
});

test("not sure, and no sources", () => {
  assert.equal(readGuide({ ...GOOD, sure: false })?.sure, false);
  assert.equal(readGuide({ ...GOOD, sources: [] })?.sure, false);
  assert.equal(readGuide({ ...GOOD, sure: "true" })?.sure, false);
  for (const output of [null, "text", [], {}, { steps: "x" }, { steps: [5, " "] }]) assert.equal(readGuide(output), null);
});

test("strange links are left out", () => {
  const bad = ["http://uidai.gov.in", "javascript:alert(1)", "https://uidai.gov.in@evil.com/", "https://127.0.0.1/", "https://localhost/", "https://a.gov.in:8080/", "data:text/html,x", "", "https://"];
  bad.forEach((link) => assert.equal(siteOf(link), null, link));
  assert.equal(siteOf("https://www.incometax.gov.in/iec"), "incometax.gov.in");
  const answer = readGuide({ ...GOOD, sources: [...bad.map((link) => ({ title: "x", link })), ...GOOD.sources, ...GOOD.sources, 5, null] });
  assert.deepEqual(answer?.sources.map(({ link }) => link), [GOOD.sources[0].link]);
});

test("the answer stays short and is only text", () => {
  const answer = readGuide({ ...GOOD, steps: Array(9).fill(`<b>x</b>\n${"a".repeat(900)}`), papers: Array(20).fill("p") });
  assert.equal(answer?.steps.length, 5);
  assert.equal(answer?.steps[0].length, 300);
  assert.equal(answer?.papers.length, 6);
});

test("nothing about codes, and strange input is refused before anything is asked", async () => {
  sent = [];
  for (const task of ["Find Papa's OTP", "Reset the bank password", "", "a".repeat(301), 5]) await read(await ask({ task }), 400);
  await read(await ask({ language: "fr-FR" }), 400);
  await read(await start(new Request("http://test/", { method: "POST", body: "x" })), 400);
  assert.equal(sent.length, 0);
});

test("the agent can't be reached at the start", async () => {
  agent = { status: "in_progress", startFails: 402 };
  await read(await ask(), 502);
  agent = { status: "in_progress" };
});

test("never for a sensitive task, a message to pass on or a finished one", () => {
  const understood: Understood = { hasRequest: true, askedBy: { name: "Papa", relation: "parent" }, summary: "Change address", dueSpoken: null, blocker: null, steps: [] };
  const task = newTask("", understood);
  assert.equal(canFindOut(task), true);
  assert.equal(canFindOut({ ...task, understood: { ...understood, sensitive: true } }), false);
  assert.equal(canFindOut({ ...task, understood: { ...understood, tell: "told" } }), false);
  assert.equal(canFindOut({ ...task, doneByUser: true }), false);
  assert.equal(canFindOut({ ...task, closedAt: "2026-12-29T10:00:00.000Z" }), false);
});

// This one uses up the day, so it comes last.
test("5 questions a day from one connection, 60 in all", async () => {
  for (let i = 0; i < 5; i++) await read(await ask({}, "10.9.9.9"));
  assert.match((await read<{ error: string }>(await ask({}, "10.9.9.9"), 429)).error, /5 questions/);
  let last = 200;
  for (let i = 0; i < 70 && last === 200; i++) last = (await ask({}, `10.8.0.${i}`)).status;
  assert.equal(last, 429);
  await later(24 * 60 * 60 * 1000, async () => read(await ask({}, "10.9.9.9")));
});
