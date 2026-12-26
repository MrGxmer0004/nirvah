import type { Asker } from "./types";

export type AskLanguage =
  | "en-IN" | "hi-IN" | "bn-IN" | "gu-IN" | "kn-IN" | "ml-IN"
  | "mr-IN" | "od-IN" | "pa-IN" | "ta-IN" | "te-IN";

/** Each language in its own script, with its English name. */
export const LANGUAGE_NAMES: Record<AskLanguage, string> = {
  "hi-IN": "हिन्दी (Hindi)",
  "en-IN": "English",
  "bn-IN": "বাংলা (Bengali)",
  "gu-IN": "ગુજરાતી (Gujarati)",
  "kn-IN": "ಕನ್ನಡ (Kannada)",
  "ml-IN": "മലയാളം (Malayalam)",
  "mr-IN": "मराठी (Marathi)",
  "od-IN": "ଓଡ଼ିଆ (Odia)",
  "pa-IN": "ਪੰਜਾਬੀ (Punjabi)",
  "ta-IN": "தமிழ் (Tamil)",
  "te-IN": "తెలుగు (Telugu)",
};

export type AskStatus = "new" | "promised" | "declined" | "done";

export interface Ask {
  id: string;
  statusCode: string;          // random, only the asker gets it
  createdAt: string;           // ISO
  from: Asker;                 // name and relation, as the asker typed them
  language: AskLanguage;       // the asker's choice
  text: string;                // the asker's own words, never rewritten
  suggestedAt: string | null;  // ISO, null for "No hurry"
  promisedAt: string | null;   // ISO, set when the user accepts
  tellMe: boolean;
  status: AskStatus;
  replyText: string | null;    // the finished reply, in `language`. When declined: the user's own words, if any
}
