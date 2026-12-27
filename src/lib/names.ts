"use client";

import { parsed, readStored, writeStored } from "./browserStore";

// How the voice should say people's names, in Devanagari. Kept on this phone only.
const KEY = "nirvah.names.v1";
const idOf = (name: string) => name.trim().toLowerCase();
const all = () => parsed<Record<string, string>>(readStored("local", KEY)) ?? {};

/** The saved names of these people only, under the spelling used here. */
export function savedNames(people: string[]): Record<string, string> {
  const saved = all();
  return Object.fromEntries(people.flatMap((name) => (Object.hasOwn(saved, idOf(name)) ? [[name, saved[idOf(name)]]] : [])));
}

export function saveName(name: string, spoken: string) {
  writeStored("local", KEY, JSON.stringify({ ...all(), [idOf(name)]: spoken.trim() }));
}
