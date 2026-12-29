// Checks "Call for me" from the button's request to the saved result. No network, no key and no real call.
//   npx tsx voice-test/call-check.ts
import assert from "node:assert/strict";
import { GET as readRoute } from "../src/app/api/calls/[id]/route";
import { POST as resultRoute } from "../src/app/api/calls/result/[secret]/route";
import { POST as startRoute } from "../src/app/api/calls/route";
import { indianPhone, isPrivate, readCallRequest, type CallResult, type CallView } from "../src/lib/calls";
import { callsReady, needsCode, pretendCall, readPretend } from "../src/lib/caller";
import { database } from "../src/lib/store";

// Made-up numbers and settings.
const PHONE = "+919800000001";
const DIGITS = "9800000001";
const SECRET = "test-secret";
const SETTINGS = {
  VERCEL_ENV: "production", CALL_API_KEY: "test-key", CALL_ORG_ID: "org", CALL_WORKSPACE_ID: "space", CALL_APP_ID: "app",
  CALL_APP_VERSION: "3", CALL_CONNECTION_ID: "line", CALL_FROM_NUMBER: "+918000000000", CALL_WEBHOOK_SECRET: SECRET,
  CALL_ALLOWED_NUMBERS: `98000 00001, +91 98000-00002`,
};
const CALL = {
  ownerName: "Kabir", contactName: "Ramesh", phone: "098000 00001", task: "Fix the kitchen tap",
  area: "Indiranagar", preferredTime: "Sunday, 11 AM", maxPrice: "500",
};
const YES = { outcome: "yes", agreed_time: "Sunday 11 AM", price: "300", note: "", needs_user: "false" };

Object.assign(process.env, SETTINGS, { SARVAM_API_KEY: "not-a-real-key" });
let now = 0;
Date.now = () => now;
/** A new day for each group of calls, because only 10 a day are allowed. */
let day = 0;
const at = (clock: string) => { now = Date.parse(`2027-01-01T${clock}:00+05:30`) + (day += 1) * 86_400_000; };

/** The values named here are as expected. Others may be there too. */
const has = (actual: object, expected: object, about?: string) => assert.deepEqual({ ...actual, ...expected }, actual, about);

// Everything that is saved or logged, to look for the phone number later.
const kept: string[] = [];
for (const level of ["log", "warn", "error", "info"] as const) {
  const print = console[level];
  console[level] = (...args: unknown[]) => {
    kept.push(args.map((arg) => (arg instanceof Error ? arg.stack : JSON.stringify(arg))).join(" "));
    if (level === "log") print(...args);
  };
}
const store = database();
for (const name of ["set", "replace"] as const) {
  const real = store[name] as (...args: unknown[]) => Promise<unknown>;
  Object.assign(store, { [name]: (...args: unknown[]) => { kept.push(JSON.stringify(args)); return real(...args); } });
}

let sent: { url: string; headers: Record<string, string>; body: string }[] = [];
let answer = async (): Promise<Response> => Response.json({ attempt_id: "a" });
let spell = async (): Promise<Response> => Response.json({ transliterated_text: "रमेश" });
globalThis.fetch = async (url, options) => {
  if (String(url).endsWith("/transliterate")) return spell();
  sent.push({ url: String(url), headers: options?.headers as Record<string, string>, body: String(options?.body) });
  return answer();
};

const post = (body: unknown, from = "10.0.0.1") => new Request("https://test.invalid", { method: "POST", body: JSON.stringify(body), headers: { "x-real-ip": from } });
async function start(changes: object = {}, from?: string) {
  const response = await startRoute(post({ ...CALL, ...changes }, from));
  return { status: response.status, ...((await response.json()) as { id?: string; error?: string }) };
}
const send = (payload: unknown, secret = SECRET) => resultRoute(post(payload), { params: Promise.resolve({ secret }) });
const read = async (id: string) => (await (await readRoute(post({}), { params: Promise.resolve({ id }) })).json()) as CallView;
const payload = (id: string, status: string, outputs: unknown, maxPrice: unknown = 500) => ({
  attempt_id: "a", status, final_agent_variables: outputs, webhook_config: { metadata: { call_id: id, max_price: maxPrice } },
  interaction_transcript: [{ role: "user", en_text: `SPOKEN WORDS, my number is ${DIGITS}` }],
});
async function ending(outputs: unknown, maxPrice?: unknown): Promise<CallResult> {
  const { id } = await start();
  await send(payload(id!, "connected", outputs, maxPrice));
  const call = await read(id!);
  assert.equal(call.status, "finished");
  return call.result!;
}

async function main() {
  // What the user typed.
  assert.equal(indianPhone("098000 00001"), PHONE);
  assert.equal(indianPhone("+91 98000-00001"), PHONE);
  for (const wrong of ["", "112", "98000 0000", "+1 415 555 0100", "98000000011", "0000000000", "abc"]) assert.equal(indianPhone(wrong), null, wrong);
  assert.deepEqual(Object.keys((readCallRequest({}) as { problems: object }).problems).length, 7);
  for (const maxPrice of ["0", "-5", "12.5", "lots", 1e9, null]) assert.ok("problems" in readCallRequest({ ...CALL, maxPrice }), String(maxPrice));
  assert.ok("request" in readCallRequest({ ...CALL, maxPrice: "₹1,500" }));

  // The call itself.
  at("11:00");
  const first = await start();
  assert.equal(first.status, 200);
  assert.ok(first.id!.length >= 16);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, "https://apps.sarvam.ai/api/outbounds/v1/orgs/org/workspaces/space/outbounds");
  assert.equal(sent[0].headers["X-API-Key"], "test-key");
  assert.deepEqual(JSON.parse(sent[0].body), {
    app_config: {
      app_id: "app", app_version: 3, connection_config: { connection_id: "line", agent_phone_number: "+918000000000" },
      agent_variables: { owner_name: "Kabir", contact_name: "रमेश", task: "Fix the kitchen tap", area: "Indiranagar", preferred_time: "Sunday, 11 AM", max_price: "500" },
    },
    user_config: { user_phone_number: PHONE },
    webhook_config: { url: `https://nirvah-eight.vercel.app/api/calls/result/${SECRET}`, metadata: { call_id: first.id, max_price: 500 } },
  });
  assert.deepEqual(await read(first.id!), { id: first.id, status: "calling", result: null });

  // A wrong secret, a result that comes twice, and one for a call we don't know.
  assert.equal((await send(payload(first.id!, "connected", YES), "wrong")).status, 404);
  assert.equal((await read(first.id!)).status, "calling");
  assert.equal((await send(payload(first.id!, "connected", YES))).status, 200);
  const done = { id: first.id, status: "finished", result: { outcome: "yes", agreedTime: "Sunday 11 AM", price: "₹300", note: "", needsUser: false } };
  assert.deepEqual(await read(first.id!), done);
  await send(payload(first.id!, "connected", { ...YES, outcome: "no" }));
  await send(payload(first.id!, "failed", null));
  assert.deepEqual(await read(first.id!), done);
  const unknown = "unknown-call-id-123456";
  assert.equal((await send(payload(unknown, "connected", YES))).status, 200);
  assert.equal((await readRoute(post({}), { params: Promise.resolve({ id: unknown }) })).status, 404);
  for (const strange of [null, "text", [], {}, { status: "connected" }, payload(first.id!, "ringing", YES), payload(first.id!, "constructor", YES)]) {
    assert.equal((await send(strange)).status, 200);
  }

  // Every way a call can end.
  for (const status of ["no_answer", "busy", "failed"]) {
    const { id } = await start();
    await send(payload(id!, status, null));
    assert.deepEqual(await read(id!), { id, status, result: null });
  }

  // Missing and strange values never become a yes.
  at("11:00");
  const unclear = { outcome: "unclear", needsUser: true };
  for (const outputs of [null, {}, "text", { ...YES, outcome: undefined }, { ...YES, outcome: "maybe" }, { ...YES, needs_user: "perhaps" }, { ...YES, needs_user: undefined }]) {
    has(await ending(outputs), unclear, JSON.stringify(outputs));
  }
  at("11:00");
  // Only one clear total is a yes. A visit charge, a guess or a range is not, even below the limit.
  for (const price of ["300 total", "₹300", "Rs. 300", "rs 300/-", "300 rupees", "300 रुपये", "कुल 300 रुपये", "total 300", "३००"]) {
    at("11:00"); // a new day, because of the 10 calls
    has(await ending({ ...YES, price }), { outcome: "yes", price: "₹300", needsUser: false });
  }
  for (const price of [
    "200 visit charge only", "visit 200, total 500 approx", "total 500 approx", "around 300", "300-400", "300 to 400", "300 se shuru",
    "300 plus parts", "300 per hour", "300 + 100", "200 300", "300k", "0", "-300", "300.50", "300 total, parts extra", "not 300",
  ]) {
    at("11:00");
    has(await ending({ ...YES, price }), { outcome: "unclear", price, needsUser: true });
  }
  for (const outputs of [{ ...YES, price: "NA" }, { ...YES, agreed_time: "" }, { ...YES, price: "1,500" }, { ...YES, price: "₹300 to visit, 900 for parts" }, { ...YES, price: "१५००" }]) {
    has(await ending(outputs), unclear, JSON.stringify(outputs));
  }
  has(await ending(YES, "a lot"), unclear);
  has(await ending({ ...YES, needs_user: true }), { outcome: "yes", needsUser: true });
  has(await ending({ outcome: " No ", needs_user: false, note: "x".repeat(900) }), { outcome: "no", needsUser: false, price: "", note: "x".repeat(200) });
  at("11:00");
  for (const number of [DIGITS, "+91 98000 00001", "98000-00001", "९८०००००००१"]) {
    const { note, agreedTime } = await ending({ ...YES, note: `Call me on ${number} later`, agreed_time: "2027-01-03 11:00" });
    assert.equal(note, "Call me on (number removed) later");
    assert.equal(agreedTime, "2027-01-03 11:00");
  }

  // Who may be called, and when.
  sent = [];
  at("11:00");
  has(await start({ phone: "98000 00003" }), { status: 403, error: "This is a test version. Nirvah can only call numbers that agreed to take part." });
  assert.equal((await start({ phone: "98000 00002" })).status, 200);
  for (const [clock, status] of [["08:59", 403], ["09:00", 200], ["23:59", 200], ["00:00", 403], ["00:30", 403]] as const) {
    at(clock);
    assert.equal((await start()).status, status, clock);
  }
  for (const task of ["Send me the OTP", "Pay the electricity bill", "Transfer money to Ramesh", "Papa ko paise bhej do"]) {
    assert.ok(isPrivate(task), task);
    assert.equal((await start({ task })).status, 400, task);
  }
  for (const task of ["Fix the kitchen tap", "Refill the BP medicine", "Pin the board to the wall in pin code 221005"]) assert.ok(!isPrivate(task) || /^Pin/.test(task), task);
  assert.equal((await start({ area: "" })).status, 400);
  assert.equal(sent.length, 3);

  // Ten a day in total, also when they are pressed at the same moment. One that can't start still counts.
  at("11:00");
  sent = [];
  answer = async () => Response.json({ detail: `bad number ${PHONE}` }, { status: 422 });
  has(await start(), { status: 502, error: "The call could not be started. Try again in a few minutes." });
  assert.equal(sent.length, 1, "never a second try");
  answer = async () => Response.json({ attempt_id: "a" });
  const many = await Promise.all(Array.from({ length: 12 }, () => start()));
  assert.equal(many.filter(({ status }) => status === 200).length, 9);
  assert.equal(many.filter(({ status }) => status === 429).length, 3);
  assert.equal(sent.length, 10);
  at("11:00");
  assert.equal((await start()).status, 200, "a new day");

  // The names can't be written in Hindi script: the call is made all the same.
  sent = [];
  spell = async () => Response.json({}, { status: 500 });
  assert.equal((await start({ contactName: "Suresh" })).status, 200);
  assert.equal(JSON.parse(sent[0].body).app_config.agent_variables.contact_name, "Suresh");

  // No answer from Sarvam: it may be ringing already, so nobody is told to try again.
  sent = [];
  answer = async () => { throw new Error(`timeout ${PHONE}`); };
  const lost = await start();
  assert.equal(lost.status, 200);
  assert.equal(sent.length, 1);
  assert.equal((await read(lost.id!)).status, "calling");
  answer = async () => Response.json({ attempt_id: "a" });

  // A missing setting, a copy that is not the live site, and pretend calls.
  sent = [];
  for (const name of Object.keys(SETTINGS) as (keyof typeof SETTINGS)[]) {
    delete process.env[name];
    const { status, error } = await start();
    // An empty list means nobody may be called.
    assert.ok(name === "CALL_ALLOWED_NUMBERS" ? status === 403 : status === 503 && error === "Calls are not set up yet.", name);
    process.env[name] = SETTINGS[name];
  }
  assert.equal(sent.length, 0, "nobody was called");
  // Previews pretend, and the live site never does.
  const request = { ...CALL, phone: PHONE, maxPrice: 500 };
  assert.ok(callsReady());
  assert.throws(() => pretendCall(request), /never happen on the live site/);
  process.env.VERCEL_ENV = "preview";
  assert.ok(callsReady());
  for (const [contactName, status, outcome] of [
    ["Ramesh", "finished", "yes"], ["no", "finished", "no"], ["expensive", "finished", "unclear"], ["address", "finished", "yes"],
    ["busy", "busy", undefined], ["nobody", "no_answer", undefined], ["failed", "failed", undefined], ["constructor", "finished", "yes"],
  ] as const) {
    const id = (await start({ contactName })).id!;
    assert.equal((await read(id)).status, "calling", contactName);
    now += 8_000;
    const call = await read(id);
    assert.deepEqual([call.status, call.result?.outcome], [status, outcome], contactName);
    assert.ok(!Buffer.from(id.slice(8), "base64url").toString().includes(DIGITS));
  }
  assert.equal(sent.length, 0, "a pretend call rings nobody");
  const pretended = pretendCall(request);
  process.env.VERCEL_ENV = "production";
  assert.equal(readPretend(pretended), null);
  delete process.env.VERCEL_ENV;
  assert.ok(!callsReady(), "a build on a laptop neither calls nor pretends");
  process.env.VERCEL_ENV = "production";

  // The passcode for judges.
  const CODE = "made-up-code-1";
  const WRONG = "wrong-code-guess";
  const judge = { phone: "98000 00003", code: CODE, agreed: true };
  const notListed = "This is a test version. Nirvah can only call numbers that agreed to take part.";
  const wrongCode = "That passcode is wrong. Nobody was called.";
  const tooMany = "That's 10 wrong passcodes today. Try again tomorrow.";
  sent = [];
  at("11:00");
  // Without the setting, or with a short one, only our list may be called, whatever is sent.
  for (const setting of [undefined, "", "short", "       a       "]) {
    if (setting === undefined) delete process.env.CALL_JUDGE_CODE;
    else process.env.CALL_JUDGE_CODE = setting;
    assert.ok(!needsCode(), setting);
    has(await start({ ...judge, code: setting ?? CODE }), { status: 403, error: notListed });
  }
  assert.equal(sent.length, 0);
  assert.equal((await start()).status, 200, "the list works as before");

  process.env.CALL_JUDGE_CODE = CODE;
  delete process.env.CALL_ALLOWED_NUMBERS;
  assert.ok(callsReady() && needsCode(), "an empty list does not hide the button");
  process.env.CALL_ALLOWED_NUMBERS = SETTINGS.CALL_ALLOWED_NUMBERS;
  at("11:00");
  sent = [];
  // No code, no tick, a wrong code and a landline: nobody is called, also not a number on the list.
  for (const phone of ["98000 00001", "98000 00003"]) {
    has(await start({ phone }), { status: 400, error: "Type the passcode." });
    has(await start({ phone, code: 12345678, agreed: true }), { status: 400, error: "Type the passcode." });
    has(await start({ phone, code: CODE }), { status: 400, error: "Ask them first, then tick this." });
    has(await start({ phone, code: CODE, agreed: "true" }), { status: 400, error: "Ask them first, then tick this." });
    has(await start({ phone, code: WRONG, agreed: true }), { status: 403, error: wrongCode });
    has(await start({ phone, code: CODE.toUpperCase(), agreed: true }), { status: 403, error: wrongCode });
  }
  has(await start({ ...judge, phone: "11 2345 6789" }), { status: 400, error: "Nirvah only calls Indian mobile numbers." });
  assert.equal(sent.length, 0);
  // The right code rings any mobile number. The wrong ones above did not count as calls.
  for (let i = 0; i < 10; i += 1) assert.equal((await start(judge)).status, 200, `call ${i + 1}`);
  assert.equal(JSON.parse(sent[0].body).user_config.user_phone_number, "+919800000003");
  assert.ok(!sent.some(({ url, body }) => (url + body).includes(CODE)), "the code goes nowhere else");
  has(await start(judge), { status: 429, error: "Nirvah has made its 10 calls for today. Try again tomorrow." });
  // It lifts no other rule.
  for (const clock of ["08:59", "00:00"]) {
    at(clock);
    has(await start(judge), { status: 403, error: "Nirvah only calls people between 9 AM and 12 AM." });
  }
  at("11:00");
  assert.equal((await start({ ...judge, task: "Send me the OTP" })).status, 400);
  // After 10 wrong codes, also sent at the same moment, even the right one is refused there. Other people may go on.
  sent = [];
  const guesses = await Promise.all(Array.from({ length: 15 }, () => start({ ...judge, code: WRONG }, "10.0.0.2")));
  assert.equal(guesses.filter(({ error }) => error === wrongCode).length, 10);
  assert.equal(guesses.filter(({ error }) => error === tooMany).length, 5);
  has(await start(judge, "10.0.0.2"), { status: 429, error: tooMany });
  assert.equal(sent.length, 0);
  assert.equal((await start(judge, "10.0.0.3")).status, 200);
  at("11:00");
  assert.equal((await start(judge, "10.0.0.2")).status, 200, "a new day");
  // Nine wrong codes and then the right one: the count starts again.
  for (let i = 0; i < 9; i += 1) await start({ ...judge, code: WRONG }, "10.0.0.4");
  assert.equal((await start(judge, "10.0.0.4")).status, 200);
  has(await start({ ...judge, code: WRONG }, "10.0.0.4"), { status: 403, error: wrongCode });
  for (const secret of [CODE, WRONG, "10.0.0.2"]) assert.ok(!kept.join("\n").includes(secret), `${secret} was saved or logged`);
  delete process.env.CALL_JUDGE_CODE;

  // Nothing saved or logged holds a phone number, a word of the call or a key.
  const all = kept.join("\n").replace(/[\s-]/g, "");
  assert.ok(kept.length > 50);
  for (const secret of [DIGITS, "9800000002", "9800000003", "SPOKENWORDS", "test-key".replace("-", ""), SECRET.replace("-", ""), "Ramesh", "Indiranagar"]) {
    assert.ok(!all.includes(secret), `${secret} was saved or logged`);
  }
  console.log("All call checks passed.");
}

void main();
