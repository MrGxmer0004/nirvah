// Keeps how a call went, for 2 days. Server only.
// Never the phone number, the transcript or anything else that Sarvam sends.
import type { CallResult, CallStatus, CallView } from "./calls";
import { indiaDay } from "./indiaTime";
import { DAY_SECONDS, StoreError, database, hashOf, looksLikeCode, type Key } from "./store";

const CALLS_A_DAY = 10;
const WRONG_CODES_A_DAY = 10;
const KEEP_CALL_SECONDS = 2 * DAY_SECONDS;

const KEYS = {
  call: (id: string): Key => `nirvah:call:${id}`,         // CallView
  ended: (id: string): Key => `nirvah:call-ended:${id}`,  // how many results came in for it
  today: (): Key => `nirvah:call-count:${indiaDay(Date.now())}`,
  codes: (address: string): Key => `nirvah:call-codes:${hashOf(`${indiaDay(Date.now())} ${address}`)}`,
};

/** Counted before the call starts, so calls pressed at the same moment cannot slip past the limit. */
export async function countCall(): Promise<void> {
  if ((await database().count(KEYS.today(), KEEP_CALL_SECONDS)) > CALLS_A_DAY) {
    throw new StoreError("Nirvah has made its 10 calls for today. Try again tomorrow.", 429);
  }
}

/** One more passcode tried from this connection today. Only a hash of its address is kept. After 10 wrong ones, no code counts. */
export async function countCode(address: string): Promise<void> {
  if ((await database().count(KEYS.codes(address), KEEP_CALL_SECONDS)) > WRONG_CODES_A_DAY) {
    throw new StoreError("That's 10 wrong passcodes today. Try again tomorrow.", 429);
  }
}

/** After the right passcode the count starts again, so it only holds wrong ones. */
export const forgetCodes = (address: string) => database().remove([KEYS.codes(address)]);

/** Saved before the call starts, because the result could come back first. */
export async function addCall(): Promise<string> {
  const id = Buffer.from(crypto.getRandomValues(new Uint8Array(18))).toString("base64url");
  const call: CallView = { id, status: "calling", result: null };
  await database().set(KEYS.call(id), JSON.stringify(call), KEEP_CALL_SECONDS);
  return id;
}

/** Only the first result counts. One for a call we don't know changes nothing. */
export async function endCall(id: string, status: Exclude<CallStatus, "calling">, result: CallResult | null): Promise<void> {
  if (!looksLikeCode(id) || !(await database().get(KEYS.call(id)))) return;
  if ((await database().count(KEYS.ended(id), KEEP_CALL_SECONDS)) > 1) return;
  const call: CallView = { id, status, result };
  await database().replace(KEYS.call(id), JSON.stringify(call));
}

export async function readCall(id: string): Promise<CallView> {
  const saved = looksLikeCode(id) ? await database().get(KEYS.call(id)) : null;
  if (!saved) throw new StoreError("This call is not here any more.", 404);
  return JSON.parse(saved) as CallView;
}
