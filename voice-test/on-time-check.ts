// Checks the alert at the promised time, from "Remind me" to the phone. No key, no network and no real alert.
//   npx tsx voice-test/on-time-check.ts
import assert from "node:assert/strict";
import { POST as onTimeRoute } from "../src/app/api/jobs/on-time/route";
import { changeReminder, runReminders, sendOnTime, stopReminder, turnOnReminder, type Reminder } from "../src/lib/reminderStore";
import { hashOf } from "../src/lib/store";
import { signatureOf, type Timer } from "../src/lib/timer";
import type { Alert, PushAddress } from "../src/lib/push";

const PHONE_KEY = "a".repeat(64);
const PHONE = hashOf(PHONE_KEY);
const ADDRESS: PushAddress = { endpoint: "https://fcm.googleapis.com/fcm/send/test", keys: { p256dh: "x", auth: "y" } };
const TODAY = "2026-12-28T17:15:00.000Z"; // 10:45 PM in India
const LATER = "2026-12-28T17:45:00.000Z";
const FAR = "2027-01-10T12:30:00.000Z";
const task = (promisedAt: string): Reminder => ({ name: "Mummy", summary: "Send the form", promisedAt, mood: "surprise" });

Object.assign(process.env, { VERCEL_ENV: "production", CRON_SECRET: "test-secret", QSTASH_TOKEN: 'QSTASH_TOKEN="test-token"', QSTASH_URL: ' "https://qstash.test/" ' });
let now = Date.parse("2026-12-28T17:00:00Z");
Date.now = () => now;

const timers: { url: string; headers: Record<string, string>; body: string }[] = [];
let answer = 201;
globalThis.fetch = (async (url: string, init: RequestInit) => {
  timers.push({ url, headers: init.headers as Record<string, string>, body: init.body as string });
  return new Response("{}", { status: answer });
}) as typeof fetch;
const alerts: Alert[] = [];
const send = async (_: PushAddress, alert: Alert) => { alerts.push(alert); return true; };

async function main() {
  // One timer, at the promised second, with nothing about the task in it.
  await turnOnReminder(PHONE_KEY, ADDRESS, "one", task(TODAY));
  assert.equal(timers.length, 1);
  assert.equal(timers[0].url, "https://qstash.test/v2/publish/https://nirvah-eight.vercel.app/api/jobs/on-time");
  assert.equal(timers[0].headers.Authorization, "Bearer test-token", "also when the whole line was pasted");
  assert.equal(timers[0].headers["Upstash-Not-Before"], String(Date.parse(TODAY) / 1000));
  assert.deepEqual(JSON.parse(timers[0].body), { phone: PHONE, id: "one", at: TODAY });
  assert.doesNotMatch(JSON.stringify(timers), /Mummy|form|fcm|test-secret/);

  // The same time sets no second timer. A new time does, and then the old one says nothing.
  await changeReminder(PHONE_KEY, "one", { ...task(TODAY), mood: "funny" });
  assert.equal(timers.length, 1);
  await changeReminder(PHONE_KEY, "one", task(LATER));
  assert.equal(timers.length, 2);
  now = Date.parse(TODAY);
  assert.equal(await sendOnTime(PHONE, "one", TODAY, send), false, "it was moved");
  now = Date.parse(LATER);
  assert.equal(await sendOnTime(PHONE, "one", LATER, send), true);
  assert.equal(await sendOnTime(PHONE, "one", LATER, send), false, "only once, even if the timer rings twice");
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].title, "Time ho gaya: Mummy");
  assert.ok(alerts[0].body.endsWith("Send the form") && alerts[0].url === "/#one" && alerts[0].tag === "nirvah-one", JSON.stringify(alerts[0]));
  await runReminders("promised_day", send);
  assert.equal(alerts.length, 1, "no 'today is the day' after the time itself");

  // A finished task stays silent.
  now = Date.parse("2026-12-28T17:00:00Z");
  await turnOnReminder(PHONE_KEY, ADDRESS, "two", task(TODAY));
  await stopReminder(PHONE_KEY, "two");
  assert.equal(await sendOnTime(PHONE, "two", TODAY, send), false);

  // An alert that could not be sent may be tried again.
  await turnOnReminder(PHONE_KEY, ADDRESS, "three", task(TODAY));
  await assert.rejects(sendOnTime(PHONE, "three", TODAY, async () => { throw new Error("busy"); }));
  assert.equal(await sendOnTime(PHONE, "three", TODAY, send), true);

  // Too far ahead for a timer: the daily job sets it later, once.
  let before = timers.length;
  await turnOnReminder(PHONE_KEY, ADDRESS, "four", task(FAR));
  await runReminders("evening", send);
  assert.equal(timers.length, before);
  now = Date.parse("2027-01-05T15:00:00Z");
  await runReminders("evening", send);
  await runReminders("evening", send);
  assert.equal(timers.length, before + 1);

  // The user hears it when no timer could be set, and a time that is over needs none.
  answer = 500;
  await assert.rejects(turnOnReminder(PHONE_KEY, ADDRESS, "five", task("2027-01-05T16:00:00.000Z")), /could not be set/);
  answer = 201;
  before = timers.length;
  await turnOnReminder(PHONE_KEY, ADDRESS, "six", task(TODAY));
  assert.equal(timers.length, before);
  // Only the live site sets timers.
  process.env.VERCEL_ENV = "preview";
  await turnOnReminder(PHONE_KEY, ADDRESS, "seven", task("2027-01-05T17:00:00.000Z"));
  assert.equal(timers.length, before);

  // Nobody else can ring one.
  const body = JSON.stringify({ phone: PHONE, id: "gone", at: TODAY } satisfies Timer);
  const ring = (signature?: string | null) => onTimeRoute(new Request("https://x.test", { method: "POST", body, headers: signature ? { "x-nirvah-signature": signature } : {} }));
  assert.equal((await ring()).status, 401);
  assert.equal((await ring("0".repeat(64))).status, 401);
  assert.equal((await ring(signatureOf(body))).status, 200);
  delete process.env.CRON_SECRET;
  assert.equal((await ring("0".repeat(64))).status, 401);
  console.log("All on-time checks passed.");
}
main().catch((error) => { console.error(error); process.exit(1); });
