"use client";

import { get } from "./api";
import { readStored, useStored, writeStored } from "./browserStore";
import { readOwner, useOwner } from "./ownerStore";

// The user's first name, as a helper sees it. Kept in this browser.
const KEY = "nirvah.my-name.v1";

export const saveMyName = (name: string) => writeStored("local", KEY, name.trim().split(/\s+/)[0]);

/** Someone who made an ask link has already typed their name once. Empty when it isn't known. */
export async function findMyName(): Promise<string> {
  const saved = readStored("local", KEY);
  const askCode = readOwner()?.askCode;
  if (saved || !askCode) return saved ?? "";
  const page = await get<{ name: string }>(`/api/ask-page/${askCode}`).catch(() => null);
  if (page) saveMyName(page.name);
  return page?.name ?? "";
}

export function useNeedsName(): boolean {
  const saved = useStored("local", KEY);
  const { askCode } = useOwner();
  return !saved && !askCode;
}
