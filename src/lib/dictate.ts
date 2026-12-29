import { SarvamError, callSarvam } from "./sarvam";

const TIMEOUT_MS = 10_000; // then there is still time to send the same recording to Saaras

/** codemix: Hindi in Devanagari and English words in English letters. translit: everything in English letters. */
export type DictateMode = "codemix" | "translit";

interface DictateAnswer {
  text?: string;
  language_code?: string | null;
  degraded?: string | null;
}

/**
 * The user's own words as clean text: no "umm", and only the corrected version of what they corrected.
 * For clips of 30 seconds or less. On a failure it throws and does not try again, because the app then sends
 * the same recording to Saaras. No saved names are sent: in a test one of them replaced another name.
 */
export async function dictate(file: File, mode: DictateMode): Promise<{ text: string; languageCode: string | null }> {
  const form = new FormData();
  form.append("file", file, file.name || "recap.webm");
  form.append("language_code", "auto"); // only read from the form, never from the web address
  form.append("mode", mode);

  const answer = await callSarvam<DictateAnswer>("/v2/dictate", form, TIMEOUT_MS);
  const text = answer.text?.trim() ?? "";
  // When only the cleaning failed, text is what was heard, which is as good as Saaras. Silence is not an error.
  if (!text && answer.degraded) throw new SarvamError("Sarvam could not write down the recording.");
  const code = answer.language_code ?? null;
  return { text, languageCode: code === "or-IN" ? "od-IN" : code };
}
