import { SarvamError, callSarvam, withOneRetry } from "./sarvam";
import type { LanguageCode } from "./types";

// First voice for each language from the context file. Nobody has compared them by ear yet.
const VOICES: Record<LanguageCode, string> = {
  "hi-IN": "simran_hi_conversation",
  "en-IN": "simran_en_conversation",
};

/** Returns the spoken text as a base64 MP3. */
export async function speak(text: string, language: LanguageCode): Promise<string> {
  return withOneRetry(async () => {
    const data = await callSarvam<{ audios?: string[] }>("/text-to-speech", {
      text,
      language_code: language,
      model: "bulbul:v4-flash",
      speaker: VOICES[language],
      output_audio_codec: "mp3",
    });
    const audio = data.audios?.[0];
    if (!audio) throw new SarvamError("Sarvam sent no audio.", true);
    return audio;
  });
}
