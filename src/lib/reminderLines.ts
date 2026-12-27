import type { Mood } from "./reminders";

// Rules for a line:
// - Nirvah speaks as itself. It never says what the person feels or said, and never counts finished tasks.
// - Playful, never guilt. No health scares and no streaks.
// - {task} is a whole English sentence, so it only stands after a colon or a full stop.
// - The user's gender is unknown: "kar loge" and "karogi" are both out.
// - It must fit in the morning and in the evening.

export const REMINDER_LINES: Record<Mood, string[]> = {
  soft: [
    "Chhoti si yaad, {name} ke liye: {task}",
    "Jab time mile, {name} ka yeh kaam dekh lena: {task}",
    "Bas itna yaad dilana tha, {name} ka kaam: {task}",
  ],
  funny: [
    "{name} ka kaam tumhare phone mein permanent room le chuka hai: {task}",
    "{name} ka kaam list mein akela baitha chai pee raha hai: {task}",
    "Breaking news! {name} ka kaam ab bhi yahin hai: {task}",
  ],
  dramatic: [
    "Picture abhi baaki hai. Agla scene {name} ke naam: {task}",
    "Background music tez ho gaya hai. {name} ka kaam saamne hai: {task}",
    "Is kahani ke hero tum ho. {name} ka kaam, take one: {task}",
  ],
  proud: [
    "Sahi insaan ke paas sahi kaam. {name} ke liye: {task}",
    "Yeh kaam tumhare bas ka hai. {name} ke liye: {task}",
    "Apna style dikhane ka mauka. {name} ka kaam: {task}",
  ],
};

/** For more than one task. {names} is "Mummy, Rohan aur 1 aur". */
export const GROUP_LINES: Record<Mood, string> = {
  soft: "{names} ke kaam yaad rahein. Ek chun lo, baaki baad mein.",
  funny: "{names} ke kaam list mein party kar rahe hain. Kisi ek ko ghar bhej do?",
  dramatic: "{names} ke kaam. Ek list. Ek hero. Pehla scene tum chuno.",
  proud: "{names} ke kaam tumhare bas ke hain. Kisi ek se shuru karo.",
};
