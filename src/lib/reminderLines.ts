import type { Mood } from "./reminders";

// Rules for a line:
// - Nirvah speaks as itself. It never says what the person feels or said, and never counts finished tasks.
// - Playful, never guilt. No health scares and no streaks.
// - {task} is a whole English sentence, so it only stands after a colon or a full stop.
// - The user's gender is unknown: "kar loge" and "karogi" are both out.
// - It must fit in the morning and in the evening.
// The team lead chose some lines that bend these on purpose. They stay word for word.

export const REMINDER_LINES: Record<Mood, string[]> = {
  soft: [
    "Chhoti si yaad, {name} ke liye: {task}",
    "Jab time mile, {name} ka yeh kaam dekh lena: {task}",
    "Bas itna yaad dilana tha, {name} ka kaam: {task}",
    "Chota sa kaam hai, karke accha lagega. {name} ke liye: {task}",
    "Raaste mein ho toh {name} ka kaam yaad rakhna: {task}",
    "Bas ek kaam, aur din ban jayega. {name} ke liye: {task}",
  ],
  funny: [
    "{name} ka kaam tumhare phone mein permanent room le chuka hai: {task}",
    "{name} ka kaam list mein akela baitha chai pee raha hai: {task}",
    "Breaking news! {name} ka kaam ab bhi yahin hai: {task}",
    'Khaali haath mat aana, "ho gaya" leke aana. {name} ka kaam: {task}',
    "{name} ka kaam waiting list mein hai. Confirm kar do: {task}",
  ],
  dramatic: [
    "Picture abhi baaki hai. Agla scene {name} ke naam: {task}",
    "Background music tez ho gaya hai. {name} ka kaam saamne hai: {task}",
    "Is kahani ke hero tum ho. {name} ka kaam, take one: {task}",
    'Itihaas yaad rakhega ki tumne yeh kaam kiya ya "kal" bola. {name} ka kaam: {task}',
    "Humne intezaar kiya... aur hero aa gaya. {name} ka kaam: {task}",
    "Ek kaam mila tha tumhe. Yaad hai... ya bhool gaye? {name} ka kaam: {task}",
    'Itihaas mein do hi log hain: "ho gaya" wale aur "kal" wale. {name} ka kaam: {task}',
  ],
  proud: [
    "Sahi insaan ke paas sahi kaam. {name} ke liye: {task}",
    "Yeh kaam tumhare bas ka hai. {name} ke liye: {task}",
    "Apna style dikhane ka mauka. {name} ka kaam: {task}",
    "Bas yeh tick karo, phir collar upar. {name} ka kaam: {task}",
    "Collar ready rakho, bas ek tick baaki hai. {name} ka kaam: {task}",
    "Kaam pe dhyaan? Bilkul samajhdaar insaan. {name} ke liye: {task}",
  ],
};

/** These join the mood's list above, but only when they are true. pickReminder checks that. */
export const WHEN_LINES = {
  papa: { mood: "soft", line: "Chota sa kaam hai, par Papa ko bada accha lagega: {task}" },
  noHurry: { mood: "soft", line: "Koi jaldi nahi, bas bhoolna mat. {name} ka kaam: {task}" },
  timePassed: { mood: "dramatic", line: "Humne intezaar kiya... aur karte hi reh gaye. {name} ka kaam: {task}" },
  promisedDay: { mood: "dramatic", line: "Ek waada kiya tha tumne. Yaad hai... ya bhool gaye? {name} ka kaam: {task}" },
} satisfies Record<string, { mood: Mood; line: string }>;

/** Each is about one kind of task, for its first evening alert only. */
export const TASK_LINES = {
  collect: { mood: "soft", line: "Raaste mein ho toh {name} ka samaan le aana." },
  callAsker: { mood: "soft", line: "Bas ek call. {name} ka din ban jayega." },
  electricityBill: { mood: "funny", line: "Bijli bill bhar do, warna mombatti wali date karni padegi. 🕯️" },
  bringHome: { mood: "funny", line: "Khaali haath ghar aaye toh apni zimmedari pe aana." },
  ticket: { mood: "funny", line: "Waiting list aapka wait nahi karegi." },
  health: { mood: "proud", line: "Sehat pe dhyaan? Bilkul samajhdaar insaan." },
} satisfies Record<string, { mood: Mood; line: string }>;

/** For the alert at the promised time itself. */
export const ON_TIME_LINES: Record<Mood, string> = {
  soft: "Yeh raha woh time. {name} ke liye: {task}",
  funny: "Tring tring! {name} ke kaam ka number aa gaya: {task}",
  dramatic: "Lights, camera, action! {name} ka kaam, abhi: {task}",
  proud: "Ab tumhari baari hai. {name} ka kaam: {task}",
};

/** For more than one task. {names} is "Mummy, Rohan aur 1 aur". */
export const GROUP_LINES: Record<Mood, string> = {
  soft: "{names} ke kaam yaad rahein. Ek chun lo, baaki baad mein.",
  funny: "{names} ke kaam list mein party kar rahe hain. Kisi ek ko ghar bhej do?",
  dramatic: "{names} ke kaam. Ek list. Ek hero. Pehla scene tum chuno.",
  proud: "{names} ke kaam tumhare bas ke hain. Kisi ek se shuru karo.",
};
