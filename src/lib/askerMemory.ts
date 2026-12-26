"use client";

import { parsed, readStored, useStored, writeStored } from "./browserStore";

// What the asker's own browser remembers. No route ever tells a status page which ask link it came from.
const LINKS = "nirvah.asked.v1"; // status code to ask code
const MOST_LINKS = 50;
const sentKey = (askCode: string) => `nirvah.sent.${askCode}`;

export interface Sent { statusCode: string; text: string }

export function rememberSent(askCode: string, sent: Sent) {
  const links = Object.entries(parsed<Record<string, string>>(readStored("local", LINKS)) ?? {});
  writeStored("local", LINKS, JSON.stringify(Object.fromEntries([...links.slice(1 - MOST_LINKS), [sent.statusCode, askCode]])));
  // Kept for this tab, so that Back or a reload shows "Sent" and not an empty form to send again.
  writeStored("session", sentKey(askCode), JSON.stringify(sent));
}

export const forgetSent = (askCode: string) => writeStored("session", sentKey(askCode), null);
export const useSent = (askCode: string) => parsed<Sent>(useStored("session", sentKey(askCode)));
export const useAskCodeOf = (statusCode: string) =>
  parsed<Record<string, string>>(useStored("local", LINKS))?.[statusCode] ?? null;
