// Keeps the messages that helpers can answer with one tap. Server only.
import type { HelpAnswer, HelpPage, HelpResult } from "./help";
import { indiaDay } from "./indiaTime";
import { DAY_SECONDS, KEEP_SECONDS, StoreError, database, hashOf, looksLikeCode, randomCode, type Key } from "./store";

const LINKS_A_DAY = 20;
const CHANGE_MS = DAY_SECONDS * 1000;

const KEYS = {
  help: (helpCode: string): Key => `nirvah:help:${helpCode}`,  // SavedHelp
  today: (address: string): Key => `nirvah:help-count:${address}`,
};

interface SavedHelp {
  owner: string;
  text: string;
  keyHash: string;           // the key itself is only in the user's browser
  answer: HelpAnswer | null;
  note: string;
  answeredAt: number | null; // the first answer, for the 24 hours to change it
}

/** A wrong code, an ended link and a wrong key all look the same. */
const gone = () => new StoreError("This link does not work any more. Ask for a new one.", 404);

async function read(helpCode: string): Promise<SavedHelp> {
  const saved = looksLikeCode(helpCode) ? await database().get(KEYS.help(helpCode)) : null;
  if (!saved) throw gone();
  return JSON.parse(saved) as SavedHelp;
}

/** Makes a link for one approved message. address is where the request came from, and only its hash is kept, for two days. */
export async function createHelp(owner: string, text: string, address: string): Promise<{ helpCode: string; helpKey: string }> {
  // Counted before saving, so requests sent at the same moment can't slip past the limit.
  const today = KEYS.today(hashOf(`${indiaDay(Date.now())} ${address}`));
  if ((await database().count(today, 2 * DAY_SECONDS)) > LINKS_A_DAY) {
    throw new StoreError("That's 20 links today. Try again tomorrow.", 429);
  }
  const helpCode = randomCode(18);
  const helpKey = randomCode(32);
  const saved: SavedHelp = { owner, text, keyHash: hashOf(helpKey), answer: null, note: "", answeredAt: null };
  await database().set(KEYS.help(helpCode), JSON.stringify(saved), KEEP_SECONDS);
  return { helpCode, helpKey };
}

// Named one by one, so a new field never reaches the helper by accident.
const forHelper = ({ owner, text, answer }: SavedHelp): HelpPage => ({ owner, text, answer });

export async function readHelpPage(helpCode: string): Promise<HelpPage> {
  return forHelper(await read(helpCode));
}

/** Saves the helper's answer. The same answer again changes nothing, and keeps the words sent with it before. */
export async function answerHelp(helpCode: string, answer: HelpAnswer, note: string): Promise<HelpPage> {
  const saved = await read(helpCode);
  if (saved.answer === answer && (!note || saved.note === note)) return forHelper(saved);
  if (saved.answeredAt !== null && Date.now() - saved.answeredAt > CHANGE_MS) {
    throw new StoreError("This answer can't be changed any more. Tell them yourself.", 409);
  }
  const changed: SavedHelp = { ...saved, answer, note, answeredAt: saved.answeredAt ?? Date.now() };
  if (!(await database().replace(KEYS.help(helpCode), JSON.stringify(changed)))) throw gone();
  return forHelper(changed);
}

export async function readHelpResult(helpCode: string, helpKey: string): Promise<HelpResult> {
  const saved = await read(helpCode);
  if (!looksLikeCode(helpKey) || hashOf(helpKey) !== saved.keyHash) throw gone();
  return { answer: saved.answer, note: saved.note };
}
