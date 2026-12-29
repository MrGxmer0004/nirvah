// "Say it in my own voice": what makes it hard to copy someone else's voice, or to make a voice say something else.
// Server only. The recording is held for one request, and is never saved or logged.
import { createHmac, timingSafeEqual } from "node:crypto";
import { LANGUAGE_NAMES, type AskLanguage } from "./asks";
import { isPrivate } from "./calls";
import { indiaDay } from "./indiaTime";
import { SarvamError, callSarvam, withOneRetry } from "./sarvam";
import { DAY_SECONDS, StoreError, database, hashOf, looksLikeCode, randomCode, type Key } from "./store";
import { inScriptOf } from "./translate";

const SENTENCE_SECONDS = 5 * 60;
const SENTENCES_A_DAY = 20;
const VOICES_A_DAY = 5;
const VOICES_A_DAY_IN_TOTAL = 60;
const REPLY_MS = 60 * 60 * 1000;
const HEAR_TIMEOUT_MS = 15_000;
const VOICE_TIMEOUT_MS = 20_000;

const KEYS = {
  sentence: (code: string): Key => `nirvah:own-voice:${code}`,
  used: (code: string): Key => `nirvah:own-voice-used:${code}`,
  sentencesToday: (address: string): Key => `nirvah:own-voice-sentences:${hashOf(`${indiaDay(Date.now())} ${address}`)}`,
  today: (address: string): Key => `nirvah:own-voice-count:${hashOf(`${indiaDay(Date.now())} ${address}`)}`,
  totalToday: (): Key => `nirvah:own-voice-total:${indiaDay(Date.now())}`,
};

// ---- Only the reply that Nirvah wrote ----

/** The words of a reply as the voice says them, with proof that they came from us. */
export interface SignedReply { text: string; language: AskLanguage; at: number; signature: string }

/** Made from a secret we already have. Without one the feature is off. */
const signingKey = () => (process.env.CRON_SECRET ? `own-voice:${process.env.CRON_SECRET}` : null);

const signatureOf = (key: string, { text, language, at }: Omit<SignedReply, "signature">) =>
  createHmac("sha256", key).update(JSON.stringify([text, language, at])).digest();

/**
 * Null when the feature is off, and for words that no copied voice should say: about a secret or a payment,
 * or with a "name" that is really a sentence. Sarvam also refuses Indian languages in English letters.
 */
export function signReply(text: string, language: AskLanguage, names: string[]): SignedReply | null {
  const key = signingKey();
  if (!key || !inScriptOf(text, language) || isPrivate(text)) return null;
  if (names.some((name) => name.trim().split(/\s+/).length > 3)) return null;
  const reply = { text, language, at: Date.now() };
  return { ...reply, signature: signatureOf(key, reply).toString("base64url") };
}

function checkReply({ text, language, at, signature }: SignedReply): void {
  const key = signingKey();
  if (!key) throw new StoreError("Your own voice could not be made. The normal voice still works.", 503);
  const right = signatureOf(key, { text, language, at });
  const given = Buffer.from(signature, "base64url");
  const age = Date.now() - at;
  if (given.length !== right.length || !timingSafeEqual(given, right) || age < 0 || age >= REPLY_MS) {
    throw new StoreError("This reply is too old for that. Make the voice reply again.", 403);
  }
}

// ---- The sentence to read ----

type SentenceLanguage = "hi-IN" | "en-IN";

/** One part from each list makes a sentence of about 10 seconds, so an old recording almost never fits. */
export const PARTS: Record<SentenceLanguage, string[][]> = {
  "en-IN": [
    [
      "This morning I watered the plants on the balcony", "Yesterday our neighbour brought us some fresh mangoes",
      "My little cousin is learning to ride a bicycle", "The old clock in the kitchen has stopped again",
      "Our train was very late because of heavy rain", "I found a blue umbrella near the front gate",
      "The cat next door likes to sleep on our sofa", "Grandfather tells the same funny story every evening",
    ],
    [
      "and then we drank hot tea with ginger", "so everyone stayed at home and played carrom",
      "but nobody in the house was worried", "and the whole street smelled of flowers",
      "so I told my best friend about it", "while the radio played a slow song",
      "and later we walked to the market", "but the soup on the table was still warm",
    ],
    [
      "before the lights went out.", "until the moon was high.", "because Sundays are always quiet.", "with my sister and her friends.",
      "as the birds flew home.", "and that made everybody laugh.", "although it was getting cold.", "just when the rice was ready.",
    ],
  ],
  "hi-IN": [
    [
      "आज सुबह मैंने बालकनी के पौधों को पानी दिया", "कल हमारे पड़ोसी ताज़े आम लेकर आए",
      "मेरा छोटा भाई साइकिल चलाना सीख रहा है", "रसोई की पुरानी घड़ी फिर से बंद हो गई",
      "तेज़ बारिश की वजह से ट्रेन देर से आई", "मुझे दरवाज़े के पास एक नीला छाता मिला",
      "पड़ोस की बिल्ली हमारे सोफ़े पर सोती है", "दादाजी हर शाम वही मज़ेदार कहानी सुनाते हैं",
    ],
    [
      "और फिर हमने अदरक वाली चाय पी", "इसलिए हम घर पर रहे और कैरम खेला",
      "लेकिन घर में किसी को चिंता नहीं थी", "और पूरी गली में फूलों की खुशबू थी",
      "इसलिए मैंने अपने दोस्त को फ़ोन किया", "और रेडियो पर धीमा गाना बज रहा था",
      "और बाद में हम बाज़ार तक पैदल गए", "लेकिन मेज़ पर रखा सूप अभी भी गरम था",
    ],
    [
      "बत्ती जाने से ठीक पहले।", "जब तक चाँद ऊपर नहीं आया।", "क्योंकि रविवार हमेशा शांत होता है।", "मेरी बहन और उसकी सहेलियों के साथ।",
      "जब पंछी घर लौट रहे थे।", "और इस बात पर सब हँस पड़े।", "हालाँकि ठंड बढ़ती जा रही थी।", "जैसे ही चावल पककर तैयार हुए।",
    ],
  ],
};

interface Sentence { language: SentenceLanguage; parts: string[] }

const random = (below: number) => crypto.getRandomValues(new Uint32Array(1))[0] % below;

/** A sentence for the user to read aloud, with a code that works once, for 5 minutes. */
export async function newSentence(language: SentenceLanguage, address: string): Promise<{ code: string; text: string; language: SentenceLanguage }> {
  if (!signingKey()) throw new StoreError("Your own voice could not be made. The normal voice still works.", 503);
  if ((await database().count(KEYS.sentencesToday(address), 2 * DAY_SECONDS)) > SENTENCES_A_DAY) throw noMoreToday();
  const parts = PARTS[language].map((list) => list[random(list.length)]);
  const code = randomCode(18);
  const saved: Sentence = { language, parts };
  await database().set(KEYS.sentence(code), JSON.stringify(saved), SENTENCE_SECONDS);
  return { code, text: parts.join(" "), language };
}

const noMoreToday = () => new StoreError("No more own voices today. Try again tomorrow. The normal voice still works.", 429);

/** Gives the sentence once. Counted first, so two requests at the same moment can't both have it. */
async function takeSentence(code: string): Promise<Sentence> {
  const first = looksLikeCode(code) && (await database().count(KEYS.used(code), 2 * SENTENCE_SECONDS)) === 1;
  const saved = first ? await database().get(KEYS.sentence(code)) : null;
  if (!saved) throw new StoreError("That sentence can't be used any more. Read a new one.", 410);
  await database().remove([KEYS.sentence(code)]);
  return JSON.parse(saved) as Sentence;
}

/** Only the letters, without the small differences in how a word can be spelled. */
const lettersOf = (text: string) =>
  text.toLowerCase().normalize("NFD").replace(/\u093c/g, "").replace(/\u0901/g, "\u0902").replace(/[^\p{L}\p{M}]/gu, "");

/** How many letters of part have to change to find it somewhere in heard, as a share of its length. */
function missingFrom(heard: string, part: string): number {
  let row: number[] = Array(heard.length + 1).fill(0); // it may start anywhere
  for (let i = 1; i <= part.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= heard.length; j += 1) {
      next[j] = Math.min(row[j - 1] + (part[i - 1] === heard[j - 1] ? 0 : 1), row[j] + 1, next[j - 1] + 1);
    }
    row = next;
  }
  return Math.min(...row) / part.length;
}

const MISSING_ALLOWED = 0.3;
const LONGER_ALLOWED = 1.35;

/** Every part of the sentence was said, and not much more. Saaras may hear a few letters differently. */
export function saidSentence(heard: string, parts: string[]): boolean {
  const said = lettersOf(heard);
  const wanted = parts.map(lettersOf);
  return said.length <= wanted.join("").length * LONGER_ALLOWED && wanted.every((part) => missingFrom(said, part) <= MISSING_ALLOWED);
}

// ---- The recording ----

const MIN_SECONDS = 3;
const MAX_SECONDS = 15; // Sarvam takes no more

/** The length of a mono 16-bit WAV, as our own screen makes it. Null for any other file. */
export function secondsOf(wav: Uint8Array): number | null {
  if (wav.length < 44) return null;
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  const word = (at: number) => String.fromCharCode(...wav.subarray(at, at + 4));
  const ours = word(0) === "RIFF" && word(8) === "WAVE" && word(12) === "fmt " && word(36) === "data"
    && view.getUint16(20, true) === 1 && view.getUint16(22, true) === 1 && view.getUint16(34, true) === 16;
  const rate = view.getUint32(24, true);
  return ours && rate >= 8000 && view.getUint32(40, true) === wav.length - 44 ? (wav.length - 44) / 2 / rate : null;
}

async function hear(voice: File, language: SentenceLanguage): Promise<string> {
  const form = new FormData();
  form.append("file", voice);
  form.append("model", "saaras:v4");
  form.append("mode", "transcribe");
  form.append("language_code", language);
  return (await callSarvam<{ transcript?: string }>("/speech-to-text", form, HEAR_TIMEOUT_MS)).transcript ?? "";
}

export interface OwnVoiceRequest { code: string; wav: Uint8Array<ArrayBuffer>; reply: SignedReply }

/** The reply in the voice of whoever read the sentence, as a base64 MP3. */
export async function ownVoice({ code, wav, reply }: OwnVoiceRequest, address: string): Promise<string> {
  const sentence = await takeSentence(code);
  checkReply(reply);
  const seconds = secondsOf(wav);
  if (seconds === null || seconds < MIN_SECONDS || seconds > MAX_SECONDS) {
    throw new StoreError("Read only the sentence, all of it. Then tap to stop.", 400);
  }
  const voice = new File([wav], "voice.wav", { type: "audio/wav" });
  try {
    if (!saidSentence(await hear(voice, sentence.language), sentence.parts)) {
      throw new StoreError("Those were not the same words. Read a new sentence.", 422);
    }
    // Counted before the voice is made, so presses at the same moment can't slip past the limits.
    if ((await database().count(KEYS.today(address), 2 * DAY_SECONDS)) > VOICES_A_DAY) throw noMoreToday();
    if ((await database().count(KEYS.totalToday(), 2 * DAY_SECONDS)) > VOICES_A_DAY_IN_TOTAL) throw noMoreToday();
    return await withOneRetry(async () => {
      // This makes one recording and forgets the voice. /voices/create would keep it at Sarvam, so it is never used.
      const form = new FormData();
      form.append("ref_audio", voice);
      form.append("text", reply.text);
      form.append("language_code", reply.language);
      form.append("output_audio_codec", "mp3");
      const { audio_b64: audio } = await callSarvam<{ audio_b64?: string }>("/voices/clone", form, VOICE_TIMEOUT_MS);
      if (!audio) throw new SarvamError("Sarvam sent no audio.", true);
      return audio;
    });
  } catch (error) {
    if (!(error instanceof SarvamError)) throw error;
    console.error("Own voice failed.", error.message);
    throw new StoreError("Your own voice could not be made. The normal voice still works.", 502);
  }
}

export function isSignedReply(value: unknown): value is SignedReply {
  const reply = value as SignedReply | null;
  return typeof reply?.text === "string" && reply.text.length <= 1000 && Object.hasOwn(LANGUAGE_NAMES, reply.language)
    && Number.isSafeInteger(reply.at) && typeof reply.signature === "string";
}
