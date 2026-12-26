"use client";

import { useSyncExternalStore } from "react";

type Kind = "local" | "session";

// Used when the browser refuses storage, for example in some private windows.
const memory = new Map<string, string>();
const listeners = new Set<() => void>();
const place = (kind: Kind) => (kind === "local" ? localStorage : sessionStorage);

export function readStored(kind: Kind, key: string): string | null {
  try {
    return place(kind).getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

export function writeStored(kind: Kind, key: string, value: string | null) {
  memory.delete(key);
  try {
    if (value === null) place(kind).removeItem(key);
    else place(kind).setItem(key, value);
  } catch {
    if (value !== null) memory.set(key, value);
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** The saved text, or null on the server and when there is none. */
export function useStored(kind: Kind, key: string): string | null {
  return useSyncExternalStore(subscribe, () => readStored(kind, key), () => null);
}

export function parsed<T>(json: string | null): T | null {
  try {
    return json ? (JSON.parse(json) as T) : null;
  } catch {
    return null;
  }
}
