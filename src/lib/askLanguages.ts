import type { AskLanguage } from "./asks";
import type { LanguageCode } from "./types";

/** The languages an asker can choose, by the name their speakers use. */
export const ASK_LANGUAGES: Record<AskLanguage, string> = {
  "en-IN": "English",
  "hi-IN": "हिन्दी",
  "bn-IN": "বাংলা",
  "gu-IN": "ગુજરાતી",
  "kn-IN": "ಕನ್ನಡ",
  "ml-IN": "മലയാളം",
  "mr-IN": "मराठी",
  "od-IN": "ଓଡ଼ିଆ",
  "pa-IN": "ਪੰਜਾਬੀ",
  "ta-IN": "தமிழ்",
  "te-IN": "తెలుగు",
};

/** Can buildReply() write this language and speak() say it? Until the others are added, they can't. */
export function canSpeak(language: AskLanguage): language is LanguageCode {
  return language === "hi-IN" || language === "en-IN";
}
