// What to ask the user when a recap leaves something out. No key and no network needed.
import type { Understood } from "./types";

export interface Answers { askedBy: string; task: string }
export const NO_ANSWERS: Answers = { askedBy: "", task: "" };

/** "own" is the user's own idea, and "nothing" is only for small talk. */
export type Missing = "asker" | "task" | "own" | "nothing";

/** The user wants something for themselves. */
export const OWN_WISH = /\b(mere liye|mujhe .*chahiye|for me|i want)\b|मेरे लिए|मुझे .*चाहिए/i;
/** Words for something that has to be done. */
export const TO_DO = new RegExp(
  "\\b(remind|tell|message|call|bring|get|buy|send|return|pay|book|collect|pick|submit|finish|complete|fill|give|take|ask|help|drop|fix|order|print|clean)\\b"
  + "|\\b\\w+n[aie] (hai|hain|h|padega|padegi|hoga|hogi)\\b|\\b(kar|de|le|bol|bata|bhej|la|dila|lauta)(na|ni|ne|do|dena|lena|dijiye|o)\\b|\\b(dena|lena|dila|yaad)\\b"
  + "|(ना|नी|ने) (है|हैं|पड़ेगा|होगा)|(देना|लेना|करना|लाना|बताना|बोलना|भेजना|दिलाना)(?![\\p{L}\\p{M}])", "iu",
);

// "Mummy ne khaana khaya" is news. "Mummy ne bola" is not.
const NEWS = /(^|\s)(ne|ने)\s(?!.*(bol|bul|kah|keh|bata|maang|mang|puch|pooch|बोल|कह|बता|माँग|मांग|पूछ))/i;

/** Is this more than small talk? A few bare words, such as "homework", are a task with details missing. */
const soundsLikeTask = (text: string) => TO_DO.test(text) || (text.trim().split(/\s+/).length <= 4 && !NEWS.test(text));

/** The next thing to ask, or null when there is enough to go on. A missing time is fine: Nirvah suggests one. */
export function whatIsMissing(text: string, understood: Understood): Missing | null {
  if (!understood.hasRequest) return OWN_WISH.test(text) ? "own" : soundsLikeTask(text) ? "asker" : "nothing";
  if (!understood.askedBy) return "asker";
  return understood.summary ? null : "task";
}

/** The user's text with their answers in front of it, as one recap. */
export function withAnswers(text: string, { askedBy, task }: Answers): string {
  const words = task.trim() ? `${task.trim().replace(/[.!]$/, "")}. ${text.trim()}` : text.trim();
  return askedBy.trim() ? `${askedBy.trim()} asked me to do this: ${words}` : words;
}
