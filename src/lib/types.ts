export type Relation = "parent" | "family" | "friend" | "other";
export type LanguageCode = "hi-IN" | "en-IN";

export interface Asker { name: string; relation: Relation }

export interface DraftStep {
  purpose: "main" | "clear_blocker";
  to: string;        // name as spoken: "Riya", "Medical shop"
  text: string;      // message ready to send
}

export interface Understood {
  hasRequest: boolean;        // false when nobody asked the user for anything
  askedBy: Asker | null;
  summary: string;            // "BP medicine refill before Saturday"
  dueSpoken: string | null;   // date words exactly as spoken
  blocker: string | null;     // "Papa is away", or null
  steps: DraftStep[];         // at most 3
  sensitive?: boolean;        // true when an ask wants an OTP, PIN, password or money sent
}

export interface ReplyInput {
  askedBy: Asker;
  confirmedFacts: string[];   // see 22.8 for the exact format
  language: LanguageCode;
}

export interface Reply {
  text: string;      // to show, save and send: Roman letters, also for Hindi
  spoken: string;    // to speak: Devanagari for Hindi, the same as text for English
}
