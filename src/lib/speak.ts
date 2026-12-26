import { SarvamError, callSarvam, withOneRetry } from "./sarvam";
import type { LanguageCode } from "./types";

// Chosen by ear on 26 December from the samples voice-test/run.ts makes: Simran sounded the warmest
// and most natural of four Hindi voices, and better than Dev in English.
const VOICES: Record<LanguageCode, { speaker: string; pace: number }> = {
  "hi-IN": { speaker: "simran_hi_conversation", pace: 1 },
  "en-IN": { speaker: "simran_en_conversation", pace: 1 },
};

/** Returns the spoken text as a base64 MP3. */
export async function speak(text: string, language: LanguageCode): Promise<string> {
  return speakWith(text, language, VOICES[language]);
}

/** speak() with a given voice, so that voice-test can compare voices through the same call. */
export async function speakWith(
  text: string,
  language: LanguageCode,
  { speaker, pace }: { speaker: string; pace: number },
): Promise<string> {
  return withOneRetry(async () => {
    const data = await callSarvam<{ audios?: string[] }>("/text-to-speech", {
      text,
      language_code: language,
      model: "bulbul:v4-flash",
      speaker,
      pace,
      output_audio_codec: "mp3",
    });
    const audio = data.audios?.[0];
    if (!audio) throw new SarvamError("Sarvam sent no audio.", true);
    return audio;
  });
}
