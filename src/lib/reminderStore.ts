// Keeps the tasks a user asked to be reminded of, and sends the alerts. Server only.
import { indiaDay } from "./indiaTime";
import type { Alert, PushAddress } from "./push";
import { pickReminder, type ReminderKind, type ReminderTask } from "./reminders";
import { bookAlert, canBook } from "./timer";
import { DAY_SECONDS, KEEP_SECONDS, StoreError, database, hashOf, looksLikeCode, type Key } from "./store";

const TASKS_A_PHONE = 50;
const NOW_A_DAY = 3;
const PHONES_AT_ONCE = 10;

export type Reminder = Pick<ReminderTask, "name" | "summary" | "promisedAt" | "mood">;
type Send = (address: PushAddress, alert: Alert) => Promise<boolean>;

// A phone is known only by the hash of a random key that stays in its browser.
const KEYS = {
  phones: "nirvah:phones" as Key,                                         // set of phones with reminders on
  phone: (phone: string): Key => `nirvah:phone:${phone}`,                 // PushAddress
  ids: (phone: string): Key => `nirvah:reminders:${phone}`,               // set of task ids
  reminder: (phone: string, id: string): Key => `nirvah:reminder:${phone}:${id}`,  // Reminder
  sent: (phone: string, id: string): Key => `nirvah:reminders-sent:${phone}:${id}`, // evening alerts since the task last changed
  dayAlert: (phone: string, id: string): Key => `nirvah:day-alert:${phone}:${id}`, // the promised time of the last promised-day alert
  timer: (phone: string, id: string): Key => `nirvah:timer:${phone}:${id}`, // the promised time its timer is set for
  onTime: (phone: string, id: string, at: string): Key => `nirvah:on-time:${phone}:${id}:${at}`,
  now: (phone: string): Key => `nirvah:send-now:${phone}:${indiaDay(Date.now())}`,
  job: (phone: string, kind: ReminderKind): Key => `nirvah:job:${kind}:${phone}:${indiaDay(Date.now())}`,
};

const gone = () => new StoreError("Reminders for this task have ended. Turn them on again.", 404);

function phoneOf(phoneKey: string): string {
  if (!looksLikeCode(phoneKey)) throw gone();
  return hashOf(phoneKey);
}

/** Every task this phone is reminded of. The ones that ended after 30 days are cleared away. */
async function remindersOf(phone: string): Promise<ReminderTask[]> {
  const ids = await database().setMembers(KEYS.ids(phone));
  if (ids.length === 0) return [];
  const [saved, sent, dayAlerts] = await Promise.all([
    database().getAll(ids.map((id) => KEYS.reminder(phone, id))),
    database().getAll(ids.map((id) => KEYS.sent(phone, id))),
    database().getAll(ids.map((id) => KEYS.dayAlert(phone, id))),
  ]);
  const ended = ids.filter((_, index) => !saved[index]);
  if (ended.length > 0) await database().removeFromSet(KEYS.ids(phone), ended);
  return ids.flatMap((id, index) => {
    const json = saved[index];
    if (!json) return [];
    const reminder = JSON.parse(json) as Reminder;
    // A phone never saves a sensitive task, and deletes one that is done.
    return [{ ...reminder, id, sentCount: Number(sent[index] ?? 0), dayAlertFor: dayAlerts[index], sensitive: false, done: false, closed: false }];
  });
}

const keysOf = (phone: string, id: string) => [KEYS.reminder(phone, id), KEYS.sent(phone, id), KEYS.dayAlert(phone, id), KEYS.timer(phone, id)];

async function forgetPhone(phone: string): Promise<void> {
  const ids = await database().setMembers(KEYS.ids(phone));
  await database().remove([KEYS.phone(phone), KEYS.ids(phone), ...ids.flatMap((id) => keysOf(phone, id))]);
  await database().removeFromSet(KEYS.phones, [phone]);
}

/**
 * Asks for an alert at the promised time. A timer can only be set a few days ahead, so the daily jobs call this again.
 * An old timer is never cancelled: when it rings, sendOnTime sees that the time has changed.
 */
async function setTimer(phone: string, id: string, promisedAt: string | null): Promise<void> {
  if (!promisedAt || !canBook(promisedAt) || (await database().get(KEYS.timer(phone, id))) === promisedAt) return;
  if (await bookAlert({ phone, id, at: promisedAt })) await database().set(KEYS.timer(phone, id), promisedAt, KEEP_SECONDS);
}

/** "Remind me". Everything saved here ends 30 days later. */
export async function turnOnReminder(phoneKey: string, address: PushAddress, id: string, reminder: Reminder): Promise<void> {
  const phone = phoneOf(phoneKey);
  const others = (await remindersOf(phone)).filter((task) => task.id !== id);
  if (others.length >= TASKS_A_PHONE) throw new StoreError("That is a lot of reminders. Finish a task first.", 429);
  // The lists come last: a job that runs right now clears an entry that has nothing behind it.
  await database().set(KEYS.reminder(phone, id), JSON.stringify(reminder), KEEP_SECONDS);
  await database().set(KEYS.phone(phone), JSON.stringify(address), KEEP_SECONDS);
  await database().remove([KEYS.sent(phone, id)]);
  await database().addToSet(KEYS.ids(phone), id, KEEP_SECONDS);
  await database().addToSet(KEYS.phones, phone, KEEP_SECONDS);
  await setTimer(phone, id, reminder.promisedAt);
}

/** The task has changed, so it gets its two evenings again. The 30 days go on. */
export async function changeReminder(phoneKey: string, id: string, reminder: Reminder): Promise<void> {
  const phone = phoneOf(phoneKey);
  if (!(await database().replace(KEYS.reminder(phone, id), JSON.stringify(reminder)))) throw gone();
  await database().remove([KEYS.sent(phone, id)]);
  await setTimer(phone, id, reminder.promisedAt);
}

/** Deletes what was saved for this task, and the phone's address with the last one. */
export async function stopReminder(phoneKey: string, id: string): Promise<void> {
  const phone = phoneOf(phoneKey);
  await database().remove(keysOf(phone, id));
  if ((await remindersOf(phone)).length === 0) await forgetPhone(phone);
}

/** One tap opens the task, or the list when the alert is about several. */
function alertFor(tasks: ReminderTask[], kind: ReminderKind): { alert: Alert; taskIds: string[] } | null {
  const picked = pickReminder(tasks, kind, new Date(Date.now()));
  if (!picked) return null;
  const { title, body, taskIds } = picked;
  return { alert: { title, body, url: taskIds.length === 1 ? `/#${taskIds[0]}` : "/" }, taskIds };
}

/** "Send me one now". Says how many are left today. It was asked for, so it never counts as one of the others. */
export async function sendOneNow(phoneKey: string, id: string, send: Send): Promise<number> {
  const phone = phoneOf(phoneKey);
  const [address, tasks] = await Promise.all([database().get(KEYS.phone(phone)), remindersOf(phone)]);
  const task = tasks.find((one) => one.id === id);
  if (!address || !task) throw gone();
  const used = await database().count(KEYS.now(phone), 2 * DAY_SECONDS);
  if (used > NOW_A_DAY) throw new StoreError("You have had three today. Try again tomorrow.", 429);
  // Always due, but after an evening alert it is no longer the first one.
  const asked = [{ ...task, sentCount: Math.min(task.sentCount, 1), dayAlertFor: null }];
  const picked = alertFor(asked, "promised_day") ?? alertFor(asked, "evening");
  if (picked && !(await send(JSON.parse(address) as PushAddress, picked.alert))) {
    await forgetPhone(phone);
    throw gone();
  }
  return NOW_A_DAY - used;
}

async function remindPhone(phone: string, kind: ReminderKind, send: Send): Promise<boolean> {
  const address = await database().get(KEYS.phone(phone));
  if (!address) {
    await database().removeFromSet(KEYS.phones, [phone]);
    return false;
  }
  const tasks = await remindersOf(phone);
  const timers = await Promise.allSettled(tasks.map(({ id, promisedAt }) => setTimer(phone, id, promisedAt)));
  if (timers.some(({ status }) => status === "rejected")) console.error("A timer was not set. The next daily job tries again.");
  const picked = alertFor(tasks, kind);
  // Vercel may start the same job twice.
  if (!picked || (await database().count(KEYS.job(phone, kind), 2 * DAY_SECONDS)) > 1) return false;
  if (!(await send(JSON.parse(address) as PushAddress, picked.alert))) {
    await forgetPhone(phone);
    return false;
  }
  await Promise.all(tasks.filter(({ id }) => picked.taskIds.includes(id)).map(({ id, promisedAt }) =>
    kind === "evening"
      ? database().count(KEYS.sent(phone, id), KEEP_SECONDS)
      : database().set(KEYS.dayAlert(phone, id), promisedAt ?? "", KEEP_SECONDS)));
  return true;
}

/** The timer of one task rang. Nothing is sent when the task is done, or was moved to another time. */
export async function sendOnTime(phone: string, id: string, at: string, send: Send): Promise<boolean> {
  const [address, tasks] = await Promise.all([database().get(KEYS.phone(phone)), remindersOf(phone)]);
  const task = tasks.find((one) => one.id === id);
  if (!address || !task || task.promisedAt !== at) return false;
  const picked = alertFor([task], "on_time");
  // The timer may ring twice.
  if (!picked || (await database().count(KEYS.onTime(phone, id, at), KEEP_SECONDS)) > 1) return false;
  let sent: boolean;
  try {
    // Its own tag, so two tasks at the same time both stay on the screen.
    sent = await send(JSON.parse(address) as PushAddress, { ...picked.alert, tag: `nirvah-${id}` });
  } catch (error) {
    await database().remove([KEYS.onTime(phone, id, at)]); // the timer tries again
    throw error;
  }
  if (!sent) await forgetPhone(phone);
  // After this, "today is the day" would come too late.
  else await database().set(KEYS.dayAlert(phone, id), at, KEEP_SECONDS);
  return sent;
}

/** A daily job: at most one alert for each phone. One phone that fails does not stop the rest. */
export async function runReminders(kind: ReminderKind, send: Send): Promise<{ sent: number; failed: number }> {
  const phones = await database().setMembers(KEYS.phones);
  const total = { sent: 0, failed: 0 };
  for (let start = 0; start < phones.length; start += PHONES_AT_ONCE) {
    const results = await Promise.allSettled(phones.slice(start, start + PHONES_AT_ONCE).map((phone) => remindPhone(phone, kind, send)));
    for (const result of results) {
      if (result.status === "rejected") total.failed += 1;
      else if (result.value) total.sent += 1;
    }
  }
  return total;
}
