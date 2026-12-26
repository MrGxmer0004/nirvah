import type { AskLanguage } from "./asks";

/** Every fixed line on the ask page and the status page. */
const ENGLISH = {
  language: "Language",
  what: (owner: string) => `What should ${owner} do for you?`,
  whatHint: "Write it, or hold the button and speak",
  when: "By when?",
  today: "Today",
  tomorrow: "Tomorrow",
  thisWeek: "This week",
  pickDay: "Pick a day",
  noHurry: "No hurry",
  day: "Which day?",
  by: (time: string) => `By ${time}`,
  name: "Your name",
  relation: (owner: string) => `Who are you to ${owner}?`,
  parent: "Parent",
  family: "Family",
  friend: "Friend",
  other: "Other",
  tellMe: "Tell me when it's done",
  safe: "Nirvah never asks for an OTP, PIN, password, card number or money.",
  send: "Send",
  sending: "Sending…",
  needText: "Write what you need first.",
  needWhen: "Choose by when.",
  dayPassed: "That day has passed. Pick another one.",
  needName: "Type your name.",
  needRelation: (owner: string) => `Choose who you are to ${owner}.`,
  sent: (owner: string) => `Sent. ${owner} will tell you when.`,
  sentPage: "The answer will show up on its own page. Keep the link to it.",
  openPage: "See the answer page",
  copy: "Copy link",
  copied: "Copied",
  sms: (owner: string) => `Let ${owner} know by SMS`,
  smsText: (owner: string, text: string) => `${owner}, I asked you for something on Nirvah: "${text}"`,
  another: (owner: string) => `Ask ${owner} for something else`,
  new: (owner: string) => `Sent to ${owner}. No answer yet.`,
  promised: (owner: string, time: string) => `${owner} said yes. By ${time}.`,
  declined: (owner: string) => `${owner} can't do this one.`,
  done: "Done.",
  play: "Play",
  pause: "Pause",
  makingVoice: "Making the voice…",
};

export type AskerText = typeof ENGLISH;

// The voice builder adds the other languages here. A language that is missing is shown in English.
const TEXTS: Partial<Record<AskLanguage, AskerText>> = { "en-IN": ENGLISH };

export const askerText = (language: AskLanguage): AskerText => TEXTS[language] ?? ENGLISH;
