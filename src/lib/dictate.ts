import { SarvamError, callSarvam } from "./sarvam";

// Sarvam asks for the names of this recording, not for everyone the user knows: a long list works worse.
const MAX_NAMES = 30;

interface DictateAnswer {
  text?: string;
  language_code?: string | null;
  degraded?: string | null;
}

/** Each name once, as plain text. Dictate refuses an empty entry and writes the others exactly as sent. */
function vocabulary(names: string[]): { word: string }[] {
  const seen = new Map<string, string>();
  for (const name of names) {
    const word = name.replace(/[^\p{L}\p{M}\p{N}\s.'’-]/gu, "").replace(/\s+/g, " ").trim();
    if (word && !seen.has(word.toLowerCase())) seen.set(word.toLowerCase(), word);
  }
  return [...seen.values()].slice(0, MAX_NAMES).map((word) => ({ word }));
}

/**
 * The user's own voice note as clean text: no "umm", and only the corrected version of what they corrected.
 * For clips of 30 seconds or less. On a failure it throws and does not try again, because the app then sends
 * the same recording to Saaras.
 */
export async function dictate(file: File, names: string[]): Promise<{ text: string; languageCode: string | null }> {
  const form = new FormData();
  form.append("file", file, file.name || "recap.webm");
  form.append("language_code", "auto"); // only read from the form, never from the web address
  form.append("mode", "codemix"); // Hindi in Devanagari, English words in English letters, as Saaras does it
  const words = vocabulary(names);
  if (words.length > 0) form.append("vocabulary", JSON.stringify(words));

  const answer = await callSarvam<DictateAnswer>("/v2/dictate", form);
  const text = answer.text?.trim() ?? "";
  // When only the cleaning failed, text is what was heard, which is as good as Saaras. Silence is not an error.
  if (!text && answer.degraded) throw new SarvamError("Sarvam could not write down the recording.");
  const code = answer.language_code ?? null;
  return { text, languageCode: code === "or-IN" ? "od-IN" : code };
}
