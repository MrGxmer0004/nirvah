// Keeps ask links and asks. Server only: it reads the Redis key.
import { createHash } from "node:crypto";
import { Redis } from "@upstash/redis";
import type { Ask, AskLanguage, AskStatus } from "./asks";
import { indiaDay } from "./indiaTime";

export const DAY_SECONDS = 24 * 60 * 60;
export const KEEP_SECONDS = 30 * DAY_SECONDS;
const ASKS_A_DAY = 10;
const VOICE_WAIT_SECONDS = 60;

/** An error whose message is safe to show to a person. */
export class StoreError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "StoreError";
  }
}

/** What the user sees of an ask. Only the asker gets the status code. */
export type OwnerAsk = Omit<Ask, "statusCode">;

/** Everything the status page may know, and nothing else (section 23.4). */
export interface StatusView {
  owner: string;
  language: AskLanguage;
  status: AskStatus;
  promisedAt: string | null;  // only while promised
  replyText: string | null;   // only when done or declined
}

export type AskAnswer =
  | { action: "accept"; promisedAt: string | null }
  | { action: "change_time"; promisedAt: string }
  | { action: "decline"; replyText: string | null }
  | { action: "done"; replyText: string | null };

// ---- The two places data can be kept ----

/** The Redis database is shared with another project, so every key says that it is ours. */
export type Key = `nirvah:${string}`;

interface Database {
  get(key: Key): Promise<string | null>;
  getAll(keys: Key[]): Promise<(string | null)[]>;
  set(key: Key, value: string, seconds: number): Promise<void>;
  /** Changes a value that still exists and leaves its end date alone. */
  replace(key: Key, value: string): Promise<boolean>;
  keepFor(key: Key, seconds: number): Promise<void>;
  /** Adds one and returns the new count. */
  count(key: Key, seconds: number): Promise<number>;
  addToSet(key: Key, member: string, seconds: number): Promise<void>;
  removeFromSet(key: Key, members: string[]): Promise<void>;
  setMembers(key: Key): Promise<string[]>;
  remove(keys: Key[]): Promise<void>;
}

function redisDatabase(url: string, token: string): Database {
  // Values are our own JSON text. Left on, the client would also turn a code like "123" into a number.
  const redis = new Redis({ url, token, automaticDeserialization: false });
  return {
    get: (key) => redis.get<string>(key),
    getAll: (keys) => redis.mget<(string | null)[]>(...keys),
    set: async (key, value, seconds) => void (await redis.set(key, value, { ex: seconds })),
    replace: async (key, value) => (await redis.set(key, value, { xx: true, keepTtl: true })) !== null,
    keepFor: async (key, seconds) => void (await redis.expire(key, seconds)),
    count: async (key, seconds) => {
      const total = await redis.incr(key);
      if (total === 1) await redis.expire(key, seconds);
      return total;
    },
    addToSet: async (key, member, seconds) => {
      await redis.sadd(key, member);
      await redis.expire(key, seconds);
    },
    removeFromSet: async (key, members) => void (await redis.srem(key, ...members)),
    setMembers: (key) => redis.smembers(key),
    remove: async (keys) => void (await redis.del(...keys)),
  };
}

function memoryDatabase(): Database {
  const entries = new Map<string, { value: string | number | Set<string>; endsAt: number }>();
  const live = (key: string) => {
    const entry = entries.get(key);
    if (entry && entry.endsAt > Date.now()) return entry;
    entries.delete(key);
    return undefined;
  };
  const endOf = (seconds: number) => Date.now() + seconds * 1000;
  const text = (key: string) => (live(key)?.value as string | undefined) ?? null;
  return {
    get: async (key) => text(key),
    getAll: async (keys) => keys.map(text),
    set: async (key, value, seconds) => void entries.set(key, { value, endsAt: endOf(seconds) }),
    replace: async (key, value) => {
      const entry = live(key);
      if (entry) entry.value = value;
      return entry !== undefined;
    },
    keepFor: async (key, seconds) => {
      const entry = live(key);
      if (entry) entry.endsAt = endOf(seconds);
    },
    count: async (key, seconds) => {
      const entry = live(key) ?? { value: 0, endsAt: endOf(seconds) };
      entry.value = (entry.value as number) + 1;
      entries.set(key, entry);
      return entry.value;
    },
    addToSet: async (key, member, seconds) => {
      const members = (live(key)?.value as Set<string> | undefined) ?? new Set<string>();
      entries.set(key, { value: members.add(member), endsAt: endOf(seconds) });
    },
    removeFromSet: async (key, members) => members.forEach((member) => (live(key)?.value as Set<string> | undefined)?.delete(member)),
    setMembers: async (key) => [...((live(key)?.value as Set<string> | undefined) ?? [])],
    remove: async (keys) => keys.forEach((key) => entries.delete(key)),
  };
}

/** Vercel may put a prefix before the names, and has used both UPSTASH_REDIS_REST_* and KV_REST_API_*. */
function redisKeys(): { url: string; token: string } | null {
  for (const [name, url] of Object.entries(process.env)) {
    if (!url || !/(UPSTASH_REDIS_REST|KV_REST_API)_URL$/.test(name)) continue;
    const token = process.env[name.replace(/URL$/, "TOKEN")];
    if (token) return { url, token };
  }
  return null;
}

// Next.js bundles each route on its own, so the shared copy has to live outside this file.
const shared = globalThis as typeof globalThis & { nirvahDatabase?: Database };

export function database(): Database {
  if (!shared.nirvahDatabase) {
    const keys = redisKeys();
    if (!keys) console.warn("No Redis keys found: asks are kept in memory and are lost on restart.");
    shared.nirvahDatabase = keys ? redisDatabase(keys.url, keys.token) : memoryDatabase();
  }
  return shared.nirvahDatabase;
}

// ---- Codes and keys ----

export function randomCode(bytes: number): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(bytes))).toString("base64url");
}

/** 24 characters. */
const newCode = () => randomCode(18);
export const looksLikeCode = (code: string) => /^[\w-]{16,64}$/.test(code);

const KEYS = {
  owner: (keyHash: string): Key => `nirvah:owner:${keyHash}`,         // the ask code of this owner
  link: (askCode: string): Key => `nirvah:link:${askCode}`,           // Link
  asks: (askCode: string): Key => `nirvah:asks:${askCode}`,           // set of ask ids
  ask: (id: string): Key => `nirvah:ask:${id}`,                       // SavedAsk
  status: (statusCode: string): Key => `nirvah:status:${statusCode}`, // the ask id
  today: (askCode: string): Key => `nirvah:count:${askCode}:${indiaDay(Date.now())}`,
  voice: (id: string): Key => `nirvah:voice:${id}`,                   // the spoken reply, base64 MP3
  voiceTurn: (id: string): Key => `nirvah:voice-turn:${id}`,          // who is making it now
};

interface Link { name: string; keyHash: string }
interface SavedAsk { askCode: string; ask: Ask }

/** Only this hash is stored, so the database never holds a working owner key or phone key. */
export const hashOf = (ownerKey: string) => createHash("sha256").update(ownerKey).digest("hex");

async function readLink(askCode: string): Promise<Link> {
  const saved = looksLikeCode(askCode) ? await database().get(KEYS.link(askCode)) : null;
  if (!saved) throw new StoreError("This link does not work any more. Ask for a new one.", 404);
  return JSON.parse(saved) as Link;
}

/** A link ends 30 days after its last use: a new ask, or a visit by the owner. */
async function keepLink(askCode: string, keyHash: string): Promise<void> {
  await Promise.all([
    database().keepFor(KEYS.link(askCode), KEEP_SECONDS),
    database().keepFor(KEYS.owner(keyHash), KEEP_SECONDS),
  ]);
}

/** The ask code that belongs to this owner key. Everything an owner can do starts here. */
async function askCodeOf(ownerKey: string): Promise<string> {
  const keyHash = hashOf(ownerKey);
  const askCode = looksLikeCode(ownerKey) ? await database().get(KEYS.owner(keyHash)) : null;
  if (!askCode) throw new StoreError("This phone has no working ask link. Share a new one.", 401);
  await keepLink(askCode, keyHash);
  return askCode;
}

function forOwner(ask: Ask): OwnerAsk {
  const { statusCode, ...rest } = ask;
  void statusCode;
  return rest;
}

// ---- What the routes use ----

export async function createOwner(name: string): Promise<{ ownerKey: string; askCode: string }> {
  const ownerKey = randomCode(32);
  const askCode = newCode();
  const link: Link = { name, keyHash: hashOf(ownerKey) };
  await database().set(KEYS.link(askCode), JSON.stringify(link), KEEP_SECONDS);
  await database().set(KEYS.owner(link.keyHash), askCode, KEEP_SECONDS);
  return { ownerKey, askCode };
}

export async function ownerName(askCode: string): Promise<string> {
  return (await readLink(askCode)).name;
}

/** The user's own first name, for whoever holds the owner key. */
export async function nameOfOwner(ownerKey: string): Promise<string> {
  return ownerName(await askCodeOf(ownerKey));
}

export type NewAsk = Pick<Ask, "from" | "language" | "text" | "suggestedAt" | "tellMe">;

/** Made with the owner's key hash, which no asker knows, so nobody can work out a phone that gives Mummy's code. */
const phoneCode = (keyHash: string, phone: string) =>
  String(parseInt(hashOf(`${keyHash}:${phone}`).slice(0, 12), 16) % 10_000).padStart(4, "0");

/** Saves the ask and returns its status code. */
export async function addAsk(askCode: string, input: NewAsk, phone = ""): Promise<string> {
  const { keyHash } = await readLink(askCode);
  // Counted before saving, so asks sent at the same moment cannot slip past the limit.
  if ((await database().count(KEYS.today(askCode), 2 * DAY_SECONDS)) > ASKS_A_DAY) {
    throw new StoreError("This link has had 10 asks today. Try again tomorrow.", 429);
  }
  const ask: Ask = {
    ...input,
    ...(looksLikeCode(phone) ? { phoneCode: phoneCode(keyHash, phone) } : {}),
    id: newCode(),
    statusCode: newCode(),
    createdAt: new Date(Date.now()).toISOString(),
    promisedAt: null,
    status: "new",
    replyText: null,
  };
  const saved: SavedAsk = { askCode, ask };
  await database().set(KEYS.ask(ask.id), JSON.stringify(saved), KEEP_SECONDS);
  await database().set(KEYS.status(ask.statusCode), ask.id, KEEP_SECONDS);
  await database().addToSet(KEYS.asks(askCode), ask.id, KEEP_SECONDS);
  await keepLink(askCode, keyHash);
  return ask.statusCode;
}

/** This owner's asks, newest first. */
export async function listAsks(ownerKey: string): Promise<OwnerAsk[]> {
  const askCode = await askCodeOf(ownerKey);
  const ids = await database().setMembers(KEYS.asks(askCode));
  if (ids.length === 0) return [];
  const saved = await database().getAll(ids.map(KEYS.ask));
  const deleted = ids.filter((_, index) => !saved[index]);
  if (deleted.length > 0) await database().removeFromSet(KEYS.asks(askCode), deleted);
  return saved
    .flatMap((json) => (json ? [forOwner((JSON.parse(json) as SavedAsk).ask)] : []))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** What the ask becomes, or an error a person can read. Tapping the same button twice changes nothing. */
function changed(ask: Ask, answer: AskAnswer): Ask {
  if (ask.status === "declined" && answer.action !== "decline") {
    throw new StoreError("You already said you can't do this one.", 409);
  }
  if (ask.status === "done" && answer.action !== "done") throw new StoreError("This one is already done.", 409);

  switch (answer.action) {
    case "accept": {
      if (ask.status === "promised") return ask;
      const promisedAt = answer.promisedAt ?? ask.suggestedAt;
      if (!promisedAt) throw new StoreError("They said no hurry, so pick a time first.", 400);
      return { ...ask, status: "promised", promisedAt };
    }
    case "change_time":
      return { ...ask, status: "promised", promisedAt: answer.promisedAt };
    case "decline":
      return ask.status === "declined" ? ask : { ...ask, status: "declined", promisedAt: null, replyText: answer.replyText };
    case "done":
      if (ask.status === "new") throw new StoreError("Say yes to this one first.", 409);
      return { ...ask, status: "done", replyText: ask.replyText ?? answer.replyText };
  }
}

export async function answerAsk(ownerKey: string, id: string, answer: AskAnswer): Promise<OwnerAsk> {
  const askCode = await askCodeOf(ownerKey);
  const json = looksLikeCode(id) ? await database().get(KEYS.ask(id)) : null;
  const saved = json ? (JSON.parse(json) as SavedAsk) : null;
  // Another owner's ask looks the same as one that does not exist.
  const gone = () => new StoreError("This ask is not here any more.", 404);
  if (!saved || saved.askCode !== askCode) throw gone();
  const ask = changed(saved.ask, answer);
  if (ask !== saved.ask && !(await database().replace(KEYS.ask(id), JSON.stringify({ askCode, ask })))) throw gone();
  return forOwner(ask);
}

async function askOfStatus(statusCode: string): Promise<SavedAsk> {
  const id = looksLikeCode(statusCode) ? await database().get(KEYS.status(statusCode)) : null;
  const json = id ? await database().get(KEYS.ask(id)) : null;
  if (!json) throw new StoreError("This page is not here any more. Asks are deleted after 30 days.", 404);
  return JSON.parse(json) as SavedAsk;
}

export async function readStatus(statusCode: string): Promise<StatusView> {
  const { askCode, ask } = await askOfStatus(statusCode);
  const { name } = await readLink(askCode);
  // Named one by one, so a field added to Ask later never reaches the asker by accident.
  return {
    owner: name,
    language: ask.language,
    status: ask.status,
    promisedAt: ask.status === "promised" ? ask.promisedAt : null,
    replyText: ask.status === "done" || ask.status === "declined" ? ask.replyText : null,
  };
}

/** The voice of a done ask's saved reply. Made on the first tap, then kept as long as the ask itself. */
export async function replyVoice(
  statusCode: string,
  make: (text: string, language: AskLanguage) => Promise<string>,
): Promise<string> {
  const { ask } = await askOfStatus(statusCode);
  if (ask.status !== "done" || !ask.replyText) {
    throw new StoreError("There is no voice for this one.", 404);
  }
  const saved = await database().get(KEYS.voice(ask.id));
  if (saved) return saved;
  // Only one request at a time may pay for a voice, however often the button is tapped.
  if ((await database().count(KEYS.voiceTurn(ask.id), VOICE_WAIT_SECONDS)) > 1) {
    throw new StoreError("The voice is being made. Try again in a minute.", 409);
  }
  const audio = await make(ask.replyText, ask.language);
  const secondsLeft = Math.ceil((new Date(ask.createdAt).getTime() - Date.now()) / 1000) + KEEP_SECONDS;
  if (secondsLeft > 0) await database().set(KEYS.voice(ask.id), audio, secondsLeft);
  return audio;
}
