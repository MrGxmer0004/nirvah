"use client";

import { parsed, readStored, useStored, writeStored } from "./browserStore";

/** Whoever holds the ownerKey is the owner, so it stays in this browser and is never shown or put in a link. */
export interface Owner { ownerKey: string; askCode: string }

const KEY = "nirvah.owner.v1";
const ENDED = '"ended"';

const asOwner = (json: string | null): Owner | null => {
  const owner = parsed<Owner>(json);
  return owner?.ownerKey ? owner : null;
};

export const readOwner = () => asOwner(readStored("local", KEY));
export const saveOwner = (owner: Owner) => writeStored("local", KEY, JSON.stringify(owner));
/** The server no longer knows this link: it ended after 30 days without use. */
export const endOwner = () => writeStored("local", KEY, ENDED);

export function useOwner(): { ownerKey: string | null; askCode: string | null; ended: boolean } {
  const json = useStored("local", KEY);
  const owner = asOwner(json);
  return { ownerKey: owner?.ownerKey ?? null, askCode: owner?.askCode ?? null, ended: json === ENDED };
}
