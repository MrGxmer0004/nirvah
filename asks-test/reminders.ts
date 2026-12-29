// Tests for the phone alerts. Everything stays in memory: no real key, no network, no credits.
//   npx tsx asks-test/reminders.ts
import assert from "node:assert/strict";
import { createECDH, createHash, randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import https from "node:https";
import { createRequire } from "node:module";
import test, { beforeEach } from "node:test";
import { generateVAPIDKeys } from "web-push";
import { GET as job } from "../src/app/api/jobs/[kind]/route";
import { POST as act } from "../src/app/api/reminders/[id]/route";
import { POST as turnOn } from "../src/app/api/reminders/route";
import { readPushAddress } from "../src/lib/push";

// These tests write reminders, so they must never reach a real database.
for (const [name, value] of Object.entries(process.env)) {
  if (/(UPSTASH_REDIS_REST|KV_REST_API)_URL$/.test(name) && !value?.startsWith("http://localhost")) {
    throw new Error("Redis keys are set. Run this without --env-file.");
  }
}
const vapid = generateVAPIDKeys();
process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = vapid.publicKey;
process.env.VAPID_PRIVATE_KEY = vapid.privateKey;
process.env.CRON_SECRET = randomBytes(16).toString("hex");

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
let clock = 0;
Date.now = () => clock;
/** 9 PM or 9 AM in India, on a day counted from Monday 4 January 2027. */
const evening = (day: number) => (clock = Date.parse("2027-01-04T21:00:00+05:30") + day * DAY);
const morning = (day: number) => (clock = Date.parse("2027-01-04T09:00:00+05:30") + day * DAY);

// ---- A phone, and the push company in the middle ----

const { decrypt } = createRequire(createRequire(import.meta.url).resolve("web-push"))("http_ece") as {
  decrypt: (body: Buffer, options: object) => Buffer;
};
function newPhone() {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const auth = randomBytes(16);
  const endpoint = `https://fcm.googleapis.com/fcm/send/${randomBytes(8).toString("hex")}`;
  return {
    phoneKey: randomBytes(32).toString("hex"),
    address: { endpoint, expirationTime: null, keys: { p256dh: ecdh.getPublicKey("base64url"), auth: auth.toString("base64url") } },
    read: (body: Buffer) => JSON.parse(decrypt(body, { version: "aes128gcm", privateKey: ecdh, authSecret: auth }).toString()) as { title: string; body: string; url: string },
  };
}
type Phone = ReturnType<typeof newPhone>;

let requests: { url: string; headers: Record<string, unknown>; body: Buffer }[] = [];
const answers = new Map<string, number>(); // what the push company says for an address, 201 unless set
https.request = ((options: { hostname: string; path: string; headers: Record<string, unknown> }, onAnswer: (response: EventEmitter) => void) => {
  const request = Object.assign(new EventEmitter(), {
    write: (body: Buffer) => void requests.push({ url: `https://${options.hostname}${options.path}`, headers: options.headers, body }),
    end: () => queueMicrotask(() => {
      const response = Object.assign(new EventEmitter(), { statusCode: answers.get(`https://${options.hostname}${options.path}`) ?? 201, headers: {} });
      onAnswer(response);
      response.emit("end");
    }),
    destroy: () => {},
  });
  return request;
}) as unknown as typeof https.request;

/** The alerts this phone got since the last look. */
function got(phone: Phone) {
  const mine = requests.filter(({ url }) => url === phone.address.endpoint);
  requests = requests.filter(({ url }) => url !== phone.address.endpoint);
  return mine.map(({ body }) => phone.read(body));
}

const post = (body: unknown) => new Request("http://test/", { method: "POST", body: JSON.stringify(body) });
const TASK = { name: "Mummy", summary: "Collect the glasses by Saturday", promisedAt: "2027-01-09T12:30:00.000Z", mood: "soft", sensitive: false };
const on = (phone: Phone, id: string, changes: object = {}) =>
  turnOn(post({ phoneKey: phone.phoneKey, address: phone.address, id, task: { ...TASK, ...changes } }));
const send = (phone: Phone, id: string, body: object) => act(post({ phoneKey: phone.phoneKey, ...body }), { params: Promise.resolve({ id }) });
const change = (phone: Phone, id: string, changes: object = {}) => send(phone, id, { action: "change", task: { ...TASK, ...changes } });
const run = (kind: string, secret: string | null = `Bearer ${process.env.CRON_SECRET}`) =>
  job(new Request("http://test/", { headers: secret === null ? {} : { authorization: secret } }), { params: Promise.resolve({ kind }) });
async function ran(kind: string) {
  const response = await run(kind);
  assert.equal(response.status, 200);
  return (await response.json()) as { sent: number; failed: number };
}
async function status(response: Promise<Response>, expected: number) {
  const answer = await response;
  const body = await answer.json();
  assert.equal(answer.status, expected, JSON.stringify(body));
  return body as Record<string, unknown>;
}

const db = globalThis as unknown as { nirvahDatabase?: { setMembers: (key: string) => Promise<string[]>; remove: (keys: string[]) => Promise<void> } };
const jobKeys = ({ phoneKey }: Phone) => {
  const hash = createHash("sha256").update(phoneKey).digest("hex");
  return [`nirvah:job:promised_day:${hash}:${new Date(clock + 5.5 * HOUR).toISOString().slice(0, 10)}`];
};
let phone: Phone;
beforeEach(async () => {
  await db.nirvahDatabase?.remove(["nirvah:phones"]); // the phones of the last test
  requests = [];
  answers.clear();
  phone = newPhone();
});

test("two evenings, then silence until the task changes", async () => {
  evening(0);
  await status(on(phone, "a"), 200);
  await ran("evening");
  const [first, ...more] = got(phone);
  assert.deepEqual([more.length, first.title, first.url], [0, "Shaam ki yaad: Mummy", "/#a"]);
  assert.equal(first.body, "Raaste mein ho toh Mummy ka samaan le aana.");
  evening(1);
  await ran("evening");
  const [second, ...others] = got(phone);
  assert.equal(others.length, 0);
  assert.ok(second.body.endsWith(": Collect the glasses by Saturday"), second.body);
  evening(2);
  await ran("evening");
  assert.equal(got(phone).length, 0);
  await status(change(phone, "a", { promisedAt: "2027-01-08T12:30:00.000Z" }), 200);
  evening(3);
  await ran("evening");
  assert.equal(got(phone).length, 1);
  // The promised day is Friday now, and only that morning.
  morning(3);
  await ran("promised-day");
  assert.equal(got(phone).length, 0);
  morning(4);
  await ran("promised-day");
  assert.equal(got(phone)[0].title, "Aaj ka vaada: Mummy");
});

test("the promised day always gets its alert, once for each promised time", async () => {
  evening(0);
  await status(on(phone, "a"), 200); // for Saturday, day 5
  for (const day of [0, 1, 2]) {
    evening(day);
    await ran("evening");
  }
  assert.equal(got(phone).length, 2);
  morning(5);
  await ran("promised-day");
  assert.deepEqual(got(phone).map(({ title }) => title), ["Aaj ka vaada: Mummy"], "though both evenings are used up");
  // Another mood, or a job that ran again hours later, is not a new promise.
  await status(change(phone, "a", { mood: "proud" }), 200);
  await db.nirvahDatabase!.remove(jobKeys(phone));
  assert.deepEqual(await ran("promised-day"), { sent: 0, failed: 0 });
  // It did not use up an evening either.
  for (const day of [5, 6, 7]) {
    evening(day);
    await ran("evening");
  }
  assert.equal(got(phone).length, 2);
  await status(change(phone, "a", { promisedAt: "2027-01-13T12:30:00.000Z" }), 200);
  morning(8);
  await ran("promised-day");
  assert.equal(got(phone).length, 0);
  morning(9);
  await ran("promised-day");
  assert.equal(got(phone).length, 1);
});

test("one alert for many tasks counts for every one of them", async () => {
  evening(0);
  for (const [id, name] of [["a", "Mummy"], ["b", "Rohan"], ["c", "Papa"]]) await status(on(phone, id, { name }), 200);
  for (const day of [0, 1]) {
    evening(day);
    await ran("evening");
    const alerts = got(phone);
    assert.equal(alerts.length, 1);
    assert.deepEqual([alerts[0].title, alerts[0].url], ["Shaam ki yaad: Mummy, Rohan aur 1 aur", "/"]);
  }
  evening(2);
  await status(change(phone, "c", { name: "Papa" }), 200);
  await ran("evening");
  assert.deepEqual(got(phone).map(({ title }) => title), ["Shaam ki yaad: Papa"], "the other two have had their two");
});

test("a job that Vercel starts twice sends one alert, and a failed alert is not counted", async () => {
  evening(0);
  const other = newPhone();
  await status(on(phone, "a"), 200);
  await status(on(other, "a"), 200);
  answers.set(phone.address.endpoint, 500);
  assert.deepEqual(await ran("evening"), { sent: 1, failed: 1 });
  assert.deepEqual(await ran("evening"), { sent: 0, failed: 0 });
  assert.equal(got(other).length, 1);
  answers.clear();
  got(phone);
  for (const day of [1, 2, 3]) {
    evening(day);
    await ran("evening");
  }
  assert.deepEqual([got(phone).length, got(other).length], [2, 1]);
});

test("a job is refused without CRON_SECRET", async () => {
  evening(0);
  await status(on(phone, "a"), 200);
  for (const secret of [null, "", "Bearer ", "Bearer undefined", "Bearer wrong", process.env.CRON_SECRET!]) {
    for (const kind of ["evening", "promised-day"]) await status(run(kind, secret), 401);
  }
  const real = process.env.CRON_SECRET;
  delete process.env.CRON_SECRET;
  for (const secret of [null, "Bearer ", "Bearer undefined"]) await status(run("evening", secret), 401);
  process.env.CRON_SECRET = real;
  assert.equal(got(phone).length, 0);
  for (const kind of ["constructor", "hourly"]) await status(run(kind), 404);
  const { crons } = JSON.parse(readFileSync("vercel.json", "utf8")) as { crons: { path: string; schedule: string }[] };
  assert.deepEqual(crons.map(({ path, schedule }) => `${schedule} ${path}`), ["0 15 * * * /api/jobs/evening", "0 3 * * * /api/jobs/promised-day"]);
});

test("only the push servers of Google, Mozilla, Apple and Microsoft are accepted", async () => {
  evening(0);
  const { keys } = phone.address;
  for (const endpoint of [
    "https://fcm.googleapis.com/fcm/send/abc:123",
    "https://jmt17.google.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/abc",
    "https://wns2-par02p.notify.windows.com/w/?token=abc",
  ]) assert.ok(readPushAddress({ endpoint, keys }), endpoint);
  for (const endpoint of [
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://fcm.googleapis.com:8443/abc",
    "https://user:pass@fcm.googleapis.com/abc",
    "https://fcm.googleapis.com@evil.example/abc",
    "https://fcm.googleapis.com.evil.example/abc",
    "https://evilfcm.googleapis.com/abc",
    "https://storage.googleapis.com/abc",
    "https://evil.google.com/abc",
    "https://evilpush.apple.com/abc",
    "https://127.0.0.1%2epush.apple.com@localhost/abc",
    "https://web.push.apple.com.evil.example/abc",
    "https://evil.example/?x=.notify.windows.com",
    "https://localhost/abc", "https://127.0.0.1/abc", "https://[::1]/abc", "https://169.254.169.254/latest/meta-data",
    "file:///etc/passwd", "not an address", "", null, 7,
  ]) {
    assert.equal(readPushAddress({ endpoint, keys }), null, String(endpoint));
    await status(turnOn(post({ phoneKey: phone.phoneKey, address: { endpoint, keys }, id: "a", task: TASK })), 400);
  }
  for (const bad of [undefined, {}, { ...keys, auth: "short" }, { ...keys, p256dh: "x".repeat(300) }]) {
    assert.equal(readPushAddress({ endpoint: phone.address.endpoint, keys: bad }), null);
  }
  await ran("evening");
  assert.equal(requests.length, 0);
});

test("a sensitive ask never gets a reminder", async () => {
  evening(0);
  await status(on(phone, "a", { sensitive: true }), 400);
  await status(on(phone, "a", { sensitive: undefined }), 400);
  await status(on(phone, "a", { summary: "Send Papa the OTP 482913" }), 400);
  await status(on(phone, "a"), 200);
  await status(change(phone, "a", { sensitive: true }), 400);
  await status(send(phone, "a", { action: "stop" }), 200);
  assert.deepEqual(await ran("evening"), { sent: 0, failed: 0 });
});

test('"Send me one now" works three times a day, and leaves the two evenings alone', async () => {
  clock = Date.parse("2027-01-04T12:00:00+05:30");
  await status(on(phone, "a"), 200);
  await status(on(phone, "b", { name: "Rohan", promisedAt: "2027-01-04T12:30:00.000Z" }), 200);
  assert.deepEqual(await status(send(phone, "a", { action: "now" }), 200), { left: 2 });
  assert.deepEqual(await status(send(phone, "b", { action: "now" }), 200), { left: 1 });
  assert.deepEqual(await status(send(phone, "a", { action: "now" }), 200), { left: 0 });
  const { error } = await status(send(phone, "a", { action: "now" }), 429);
  assert.equal(error, "You have had three today. Try again tomorrow.");
  assert.deepEqual(got(phone).map(({ title }) => title), ["Shaam ki yaad: Mummy", "Aaj ka vaada: Rohan", "Shaam ki yaad: Mummy"]);
  for (const day of [0, 1, 2]) {
    evening(day);
    await ran("evening");
  }
  assert.equal(got(phone).length, 2);
  assert.deepEqual(await status(send(phone, "a", { action: "now" }), 200), { left: 2 }, "after two ignored ones, a test still works");
});

test('"Send me one now" keeps the first-evening line for a task that has had no evening alert', async () => {
  evening(0);
  await status(on(phone, "a"), 200);
  const now = async () => {
    await status(send(phone, "a", { action: "now" }), 200);
    return got(phone)[0].body;
  };
  const first = "Raaste mein ho toh Mummy ka samaan le aana.";
  assert.equal(await now(), first);
  await ran("evening");
  assert.equal(got(phone)[0].body, first, "a test does not use it up");
  for (const day of [1, 2]) {
    evening(day);
    assert.notEqual(await now(), first);
    await ran("evening");
    got(phone);
  }
});

test("a finished task is deleted, and the phone's address with the last one", async () => {
  evening(0);
  await status(on(phone, "a"), 200);
  await status(on(phone, "b", { name: "Rohan" }), 200);
  await status(send(phone, "a", { action: "stop" }), 200);
  await status(change(phone, "a"), 404);
  await ran("evening");
  assert.equal(got(phone)[0].title, "Shaam ki yaad: Rohan");
  await status(send(phone, "b", { action: "stop" }), 200);
  assert.deepEqual(await db.nirvahDatabase!.setMembers("nirvah:phones"), []);
  await status(send(phone, "b", { action: "now" }), 404);
});

test("reminders end 30 days after they were turned on, even if the task changes", async () => {
  evening(0);
  await status(on(phone, "a"), 200);
  evening(29);
  await status(change(phone, "a"), 200);
  await ran("evening");
  assert.equal(got(phone).length, 1);
  evening(31);
  await status(change(phone, "a"), 404);
  assert.deepEqual(await ran("evening"), { sent: 0, failed: 0 });
});

test("a phone that turned alerts off is forgotten", async () => {
  evening(0);
  await status(on(phone, "a"), 200);
  answers.set(phone.address.endpoint, 410);
  assert.deepEqual(await ran("evening"), { sent: 0, failed: 0 });
  await status(change(phone, "a"), 404);
});

test("another phone's key changes nothing, and nothing private is said or logged", async () => {
  evening(0);
  await status(on(phone, "a"), 200);
  const logged: string[] = [];
  const { error: realError } = console;
  console.error = (...words: unknown[]) => void logged.push(words.map(String).join(" "));
  try {
    const stranger = { ...newPhone(), address: phone.address };
    for (const body of [{ action: "now" }, { action: "change", task: TASK }]) await status(send(stranger, "a", body), 404);
    await status(send(stranger, "a", { action: "stop" }), 200);
    for (const phoneKey of ["", "x", "../..", null, 7]) await status(act(post({ phoneKey, action: "now" }), { params: Promise.resolve({ id: "a" }) }), 404);
    answers.set(phone.address.endpoint, 500);
    const { error } = await status(send(phone, "a", { action: "now" }), 502);
    assert.equal(error, "The alert could not be sent. Try again.");
  } finally {
    console.error = realError;
  }
  assert.deepEqual(logged, ["An alert was not sent: 500."]);
  answers.clear();
  got(phone);
  await ran("evening");
  assert.equal(got(phone).length, 1);
});

test("bad details are refused, and every key starts with nirvah:", async () => {
  evening(0);
  for (const changes of [{ name: "" }, { name: "x".repeat(61) }, { summary: " " }, { summary: "x".repeat(1001) }, { promisedAt: null }, { promisedAt: "soon" }, { mood: "angry" }, { mood: "constructor" }]) {
    await status(on(phone, "a", changes), 400);
  }
  for (const id of ["", "a:b", "a/b", "x".repeat(65)]) await status(on(phone, id), 400);
  await status(send(phone, "a", { action: "explode" }), 400);
  await status(turnOn(new Request("http://test/", { method: "POST", body: "{" })), 400);

  const shared = globalThis as unknown as { nirvahDatabase: Record<string, (...args: unknown[]) => unknown> };
  const real = shared.nirvahDatabase;
  const keys: string[] = [];
  shared.nirvahDatabase = new Proxy(real, {
    get: (target, method: string) => (...args: unknown[]) => {
      keys.push(...([args[0]].flat() as string[]));
      return target[method](...args);
    },
  });
  try {
    await status(on(phone, "a"), 200);
    await status(send(phone, "a", { action: "now" }), 200);
    await ran("evening");
    morning(5);
    await ran("promised-day");
    await status(send(phone, "a", { action: "stop" }), 200);
  } finally {
    shared.nirvahDatabase = real;
  }
  assert.deepEqual([...new Set(keys.map((key) => key.split(":")[1]))].sort(), ["day-alert", "job", "phone", "phones", "reminder", "reminders", "reminders-sent", "send-now"]);
  assert.deepEqual(keys.filter((key) => !key.startsWith("nirvah:") || key.includes(phone.phoneKey)), []);
});
