import type { AskLanguage } from "./asks";
import { SarvamError, callSarvam, withOneRetry } from "./sarvam";
import { inScriptOf } from "./translate";

// Hindi and English were chosen by ear on 26 December from the samples voice-test/run.ts makes: Simran sounded
// the warmest and most natural of four Hindi voices, and better than Dev in English.
// The other nine are a conversation or companion voice of that language where there is one. Nobody has compared them by ear yet.
const VOICES: Record<AskLanguage, { speaker: string; pace: number }> = {
  "en-IN": { speaker: "simran_en_conversation", pace: 1 },
  "hi-IN": { speaker: "simran_hi_conversation", pace: 1 },
  "bn-IN": { speaker: "roopa_bn_conversational", pace: 1 },
  "gu-IN": { speaker: "pooja_gu_conversational", pace: 1 },
  "kn-IN": { speaker: "chaitra_kn_conversation", pace: 1 },
  "ml-IN": { speaker: "anagha_ml_companion", pace: 1 },
  "mr-IN": { speaker: "ishita_mr_conversational", pace: 1 },
  "od-IN": { speaker: "rashmita_or_companion", pace: 1 },
  "pa-IN": { speaker: "anand_pa_conversation", pace: 1 },
  "ta-IN": { speaker: "nila_ta_customer", pace: 1 },
  "te-IN": { speaker: "kavitha_te_conversation", pace: 1 },
};

/**
 * A reply that could not be translated is still in English, so an English voice has to read it.
 * Hindi may come in Roman letters and still be Hindi.
 */
export const voiceLanguage = (text: string, language: AskLanguage): AskLanguage =>
  language === "hi-IN" || inScriptOf(text, language) ? language : "en-IN";

/** Returns the spoken text as a base64 MP3. */
export async function speak(text: string, language: AskLanguage): Promise<string> {
  const spoken = voiceLanguage(text, language);
  return speakWith(text, spoken, VOICES[spoken]);
}

/** speak() with a given voice, so that voice-test can compare voices through the same call. */
export async function speakWith(
  text: string,
  language: AskLanguage,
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
