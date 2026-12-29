"use client";

import { ApiError, post, problemText } from "./api";
import { readStored, writeStored } from "./browserStore";
import type { Mood } from "./reminders";
import { changeTask, readTasks } from "./taskStore";
import { taskState, topicOf, type SavedTask } from "./tasks";

// Phone alerts for a task. Nothing here asks for permission or saves anything before a tap on "Remind me".

const KEY = "nirvah.phone.v1";
const KEEP_MS = 30 * 24 * 60 * 60 * 1000; // as long as the server keeps it
const OTHER_WAY = "“Add to calendar” works without them.";

export type MoodChoice = Mood | "surprise";

/** Whoever holds this key can stop or change this phone's reminders, so it is never shown. */
function phoneKey(): string {
  const saved = readStored("local", KEY);
  if (saved) return saved;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  writeStored("local", KEY, key);
  return key;
}

/** What the server saves about the task, and nothing else. */
const details = (task: SavedTask, mood: MoodChoice) => ({
  name: task.understood.askedBy?.name.slice(0, 60) ?? "",
  summary: topicOf(task).slice(0, 1000),
  promisedAt: task.promisedAt ?? null,
  mood,
  sensitive: Boolean(task.understood.sensitive),
});

/** Changes whenever the task does. The reply text is left out: writing it is not a step forward. */
const versionOf = (task: SavedTask, mood: MoodChoice) =>
  JSON.stringify([details(task, mood), task.steps.map(({ to, text, state }) => [to, text, state])]);

const setRemind = (id: string, remind: SavedTask["remind"]) => changeTask(id, (task) => ({ ...task, remind }));
const act = <T>(id: string, body: object) => post<T>(`/api/reminders/${id}`, { ...body, phoneKey: phoneKey() });
const isGone = (error: unknown) => error instanceof ApiError && error.status === 404;

function bytesOf(base64url: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(base64url.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));
}

async function pushAddress(publicKey: string): Promise<PushSubscription> {
  await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
  const { pushManager } = await navigator.serviceWorker.ready;
  const options = { userVisibleOnly: true, applicationServerKey: bytesOf(publicKey) };
  try {
    return await pushManager.subscribe(options);
  } catch (error) {
    // An address made with an older key of ours has to go first.
    const old = await pushManager.getSubscription();
    if (!old) throw error;
    await old.unsubscribe();
    return pushManager.subscribe(options);
  }
}

/** "Remind me". Returns what went wrong, or an empty string. */
export async function turnOnReminders(task: SavedTask): Promise<string> {
  if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) {
    return /iPhone|iPad|iPod/.test(navigator.userAgent)
      ? `On an iPhone, alerts work only when you open Nirvah from your home screen. ${OTHER_WAY}`
      : `This browser can't show alerts. ${OTHER_WAY}`;
  }
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!publicKey) return `Phone alerts are not set up yet. ${OTHER_WAY}`;
  if ((await Notification.requestPermission()) !== "granted") {
    return `Alerts are off for Nirvah. Allow them in your browser's settings, then try again. ${OTHER_WAY}`;
  }
  let address: PushSubscription;
  try {
    address = await pushAddress(publicKey);
  } catch (error) {
    console.error(error);
    return `This phone could not set up alerts. ${OTHER_WAY}`;
  }
  const mood = "surprise";
  try {
    await post("/api/reminders", { phoneKey: phoneKey(), address, id: task.id, task: details(task, mood) });
  } catch (error) {
    return problemText(error);
  }
  setRemind(task.id, { mood, since: new Date().toISOString(), version: versionOf(task, mood) });
  return "";
}

/** Tells the server what changed. What fails now is sent the next time the app is opened. */
async function sync() {
  for (const task of readTasks()) {
    if (!task.remind) continue;
    const { mood, since, version } = task.remind;
    try {
      if (Date.now() - Date.parse(since) > KEEP_MS) {
        setRemind(task.id, undefined);
      } else if (["ready_to_tell", "closed"].includes(taskState(task)) || task.understood.sensitive) {
        // Once it is done, "do this" is no longer true, even before they have been told.
        await act(task.id, { action: "stop" });
        setRemind(task.id, undefined);
      } else if (versionOf(task, mood) !== version) {
        await act(task.id, { action: "change", task: details(task, mood) });
        const sent = versionOf(task, mood);
        changeTask(task.id, (now) => (now.remind ? { ...now, remind: { ...now.remind, version: sent } } : now));
      }
    } catch (error) {
      if (isGone(error)) setRemind(task.id, undefined);
    }
  }
}

// One at a time, so an older change never lands on top of a newer one.
let last = Promise.resolve();
export const syncReminders = () => (last = last.then(sync));

export const setMood = (id: string, mood: MoodChoice) =>
  changeTask(id, (task) => (task.remind ? { ...task, remind: { ...task.remind, mood } } : task));

export async function stopReminders(id: string): Promise<string> {
  try {
    await syncReminders();
    await act(id, { action: "stop" });
  } catch (error) {
    if (!isGone(error)) return problemText(error);
  }
  setRemind(id, undefined);
  return "";
}

/** How many are left today, or what went wrong. */
export async function sendOneNow(id: string): Promise<{ left: number } | { problem: string }> {
  try {
    await syncReminders();
    return await act<{ left: number }>(id, { action: "now" });
  } catch (error) {
    if (isGone(error)) setRemind(id, undefined);
    // These say what to do next, so they need no "Try again" in front.
    return { problem: (error instanceof ApiError && error.message) || problemText(error) };
  }
}
