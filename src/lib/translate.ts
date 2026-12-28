import type { AskLanguage } from "./asks";
import { SarvamError, callSarvam, withOneRetry } from "./sarvam";

const MAX_LENGTH = 1000; // Mayura's own limit

/** When translated is false, text is still the line that went in. */
export interface Translation { text: string; translated: boolean }

/**
 * Puts a line into another language, with Mayura. Every number and name must survive, or the line comes back as it was.
 * A name at the start ("Mummy, ...") is set by code, because Mayura likes to turn "Mummy" into its own word for mother.
 */
export async function translate(text: string, from: AskLanguage, to: AskLanguage, names: string[] = []): Promise<Translation> {
  if (from === to) return { text, translated: true };
  if (!text.trim() || text.length > MAX_LENGTH) return { text, translated: false };
  try {
    return await withOneRetry(async () => {
      const first = names.find((name) => text.startsWith(`${name}, `));
      const input = first ? text.slice(first.length + 2) : text;
      const inside = names.filter((name) => hasWord(input, name));
      const start = first ? `${await nameIn(first, to)}, ` : "";
      const spelled = await Promise.all(inside.map((name) => nameIn(name, to)));

      const data = await callSarvam<{ translated_text?: string }>("/translate", {
        input,
        source_language_code: from,
        target_language_code: to,
        model: "mayura:v1",
        mode: "modern-colloquial",
        output_script: to === "en-IN" ? undefined : "fully-native", // else "form" and "receipt" stay in English letters
      });
      const answer = (data.translated_text ?? "").trim().replace(SPELLED_RS, "₹");
      const lost = whatIsLost(input, answer, to, inside, spelled);
      if (lost) throw new SarvamError(`The translation lost something: ${lost}.`, true);
      return { text: start + answer, translated: true };
    });
  } catch (error) {
    console.error(`Not translated to ${to}.`, error instanceof Error ? error.message : "unknown");
    return { text, translated: false };
  }
}

// "₹450" sometimes comes back as the letters R and S, which a voice would read out one by one.
const SPELLED_RS = /(আর\.\s?এস\.|ആർ\.\s?എസ്\.|\bRs\.?)\s*(?=\d)/g;

function whatIsLost(input: string, answer: string, to: AskLanguage, names: string[], spelled: string[]): string | null {
  if (!inScriptOf(answer, to)) return "it is not in the right script";
  // Compared both ways, so a number that was added is caught too.
  if (numbersIn(input).join() !== numbersIn(answer).join()) return "a number";
  if (names.some((name, i) => !hasName(answer, name, spelled[i]))) return "a name";
  return null;
}

// ---- Scripts. Unicode gives each Indian script 128 places, in the same order. ----

const SCRIPTS: Record<AskLanguage, RegExp> = {
  "en-IN": /[a-z]/i,
  "hi-IN": /\p{Script=Devanagari}/u,
  "bn-IN": /\p{Script=Bengali}/u,
  "gu-IN": /\p{Script=Gujarati}/u,
  "kn-IN": /\p{Script=Kannada}/u,
  "ml-IN": /\p{Script=Malayalam}/u,
  "mr-IN": /\p{Script=Devanagari}/u,
  "od-IN": /\p{Script=Oriya}/u,
  "pa-IN": /\p{Script=Gurmukhi}/u,
  "ta-IN": /\p{Script=Tamil}/u,
  "te-IN": /\p{Script=Telugu}/u,
};

export const inScriptOf = (text: string, language: AskLanguage) => SCRIPTS[language].test(text);

const INDIAN = /[\u0900-\u0d7f]/;
/** The letter's place in its own script, so that one table reads all of them. */
const placeOf = (letter: string) => (letter.charCodeAt(0) - 0x900) % 0x80;

/** "₹1,450 at ६" gives ["1450", "6"], sorted, because another language may order them differently. */
export function numbersIn(text: string): string[] {
  const plain = text.replace(/[\u0900-\u0d7f]/g, (letter) => {
    const digit = placeOf(letter) - 0x66;
    return digit >= 0 && digit <= 9 ? String(digit) : letter;
  });
  return (plain.replace(/(\d),(?=\d)/g, "$1").match(/\d+/g) ?? []).sort();
}

// ---- Names ----

const spelledNames = new Map<string, string>();

/** How the name is written in the other language. Asked once, then remembered. */
export async function nameIn(name: string, to: AskLanguage): Promise<string> {
  if (inScriptOf(name, to)) return name;
  const key = `${to}:${name}`;
  const known = spelledNames.get(key);
  if (known) return known;
  const inEnglish = INDIAN.test(name) ? await transliterate(name, languageOf(name), "en-IN") : name;
  const spelled = to === "en-IN" ? inEnglish : await transliterate(inEnglish, "en-IN", to);
  // A name that would be read wrongly is worse than one in English letters.
  const safe = sound(spelled) === sound(inEnglish) ? spelled : name;
  spelledNames.set(key, safe);
  return safe;
}

const languageOf = (name: string) =>
  (Object.keys(SCRIPTS) as AskLanguage[]).find((language) => language !== "en-IN" && inScriptOf(name, language)) ?? "hi-IN";

async function transliterate(input: string, from: AskLanguage, to: AskLanguage): Promise<string> {
  const data = await callSarvam<{ transliterated_text?: string }>("/transliterate", {
    input, source_language_code: from, target_language_code: to,
  });
  const answer = (data.transliterated_text ?? "").trim();
  if (!answer) throw new SarvamError("Sarvam sent no name.", true);
  return answer;
}

const wordsOf = (text: string) => text.split(/[^\p{L}\p{M}]+/u).filter(Boolean);
const hasWord = (text: string, name: string) => ` ${wordsOf(text).join(" ")} `.includes(` ${wordsOf(name).join(" ")} `);

/** Is the name still there? It may have an ending, as in "रियाने", or another spelling with the same sound. */
export function hasName(text: string, name: string, spelled: string): boolean {
  const words = wordsOf(text);
  return wordsOf(name).every((part, i) => {
    const asked = wordsOf(spelled)[i];
    const heard = sound(part);
    return words.some(
      (word) =>
        word.toLowerCase().startsWith(part.toLowerCase()) ||
        (asked !== undefined && word.startsWith(asked)) ||
        // One sound alone, such as the R of "Riya", would match too much. Then the Y has to be there as well.
        (heard.length > 1 ? sound(word).startsWith(heard) : sound(word, true) === sound(part, true)),
    );
  });
}

// The place of each consonant, by sounds that change between languages: Tamil writes G as K, Bengali writes V as B.
const PLACES: [first: number, last: number, sound: string][] = [
  [0x02, 0x02, "n"], [0x05, 0x14, "a"], [0x15, 0x18, "k"], [0x19, 0x19, "n"], [0x1a, 0x1d, "s"], [0x1e, 0x1e, "n"],
  [0x1f, 0x22, "t"], [0x23, 0x23, "n"], [0x24, 0x27, "t"], [0x28, 0x29, "n"], [0x2a, 0x2d, "p"], [0x2e, 0x2e, "m"],
  [0x2f, 0x2f, "y"], [0x30, 0x31, "r"], [0x32, 0x34, "l"], [0x35, 0x35, "p"], [0x36, 0x38, "s"], [0x39, 0x39, "h"],
  [0x4e, 0x4e, "t"], [0x58, 0x5a, "k"], [0x5b, 0x5b, "s"], [0x5c, 0x5d, "t"], [0x5e, 0x5e, "p"], [0x5f, 0x5f, "y"],
  [0x70, 0x70, "n"], [0x7a, 0x7b, "n"], [0x7c, 0x7c, "r"], [0x7d, 0x7e, "l"], [0x7f, 0x7f, "k"],
];

const LATIN: [RegExp, string][] = [
  [/ch|sh/g, "s"], [/x/g, "ks"], [/([kgtdpb])h/g, "$1"], [/[cgq]/g, "k"], [/[jz]/g, "s"], [/d/g, "t"], [/[bfvw]/g, "p"],
  [/(?<![aeiou])y(?![aeiou])/g, "i"], [/(?<=.)[aeiou]/g, ""], [/^[aeiou]/, "a"],
];

/** The consonants of a word in a rough form that is the same in every script: "Rohan" and "ரோஹன்" are both "rn". */
function sound(text: string, keepY = false): string {
  const rough = wordsOf(text.normalize("NFC")).map((word) => {
    if (!INDIAN.test(word)) return LATIN.reduce((left, [from, to]) => left.replace(from, to), word.toLowerCase());
    return [...word]
      .map((letter, i) => {
        const place = placeOf(letter);
        const found = PLACES.find(([first, last]) => place >= first && place <= last)?.[2] ?? "";
        // Inside a word, a full vowel letter is a Y: Punjabi writes "Riya" as "Ri-aa".
        return found === "a" && i > 0 ? "y" : found;
      })
      .join("");
  });
  return rough.map((word) => word.replace(keepY ? /h/g : /[hy]/g, "").replace(/n+m/g, "m").replace(/(.)\1+/g, "$1")).join(" ");
}
