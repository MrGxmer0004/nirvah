import { OWN_WISH, TO_DO } from "./clarify";
import { GENDERED } from "./gender";
import { SarvamError, chatJson, type ChatMessage } from "./sarvam";
import type { DraftStep, Relation, Understood } from "./types";
import { UNDERSTAND_SYSTEM_PROMPT, UNDERSTOOD_SCHEMA } from "./understandPrompt";

const RELATIONS: Relation[] = ["parent", "family", "friend", "other"];
const MAX_STEPS = 3;
const SHOP_WORDS = /shop|store|medical|chemist|pharmacy|clinic|hospital|office|bank|tailor|bakery|laundry|service|centre|center|mechanic/i;
const IS_SHOP = new RegExp(`${SHOP_WORDS.source}|dukaa?n|wala|wale|दुकान`, "i");
// "Buy milk" needs no message to a shop. Only a shop that was mentioned can have something to prepare.
const SHOP_SAID = new RegExp(`${IS_SHOP.source}|dar[zj]i|parlou?r|electrician|plumber|वाल[ाेी]|दर्ज़?ी|मेडिकल|টেইলর|দোকান|દુકાન|ਦੁਕਾਨ|ਦਰਜ਼ੀ|கடை|దుకాణ|షాప|ಅಂಗಡಿ|കട|ଦୋକାନ`, "i");

// Section 22.7 fixes these, so code decides them and not the model.
const PARENT_WORDS = /^(mummy|mumma|mum|mom|mama|maa|ma|amma|mother|papa|dad|daddy|baba|appa|father|aai|ammi|abbu|achha?n|na+nna|bou|bapa|bapu|pappa|मम्मी|माँ|मां|पापा)$/i;
const FAMILY_WORDS = /\b(didi|di|bhaiya|bhai|behen|sister|brother|dada|dadi|nana|nani|grandma|grandpa|cousin|chacha|chachi|mausi|mausa|bua|fufa|mama ji|mami|tau|tai|uncle|aunty|aunt)$|(दीदी|भैया|भाई|दादी|दादा|नानी|नाना|चाचा|चाची|मौसी|बुआ)$/i;

// Places cannot answer a message.
const PLACE_WORDS = /^(the )?(main )?(gate|hostel|home|ghar|class|college|school|station|room|mess|market)$|\b(place|counter|spot)$/i;

// "Chashma ready hai." tells the shop what it knows. "Kya ready hai?" and "Jab ready hai, batana" still ask for something.
const READY = /\b(ready|taiyaa?r|tayyaa?r) (hai|hain|ho (gaya|gayi|gaye|chuka|chuki|chuke) (hai|hain))\b|(तैयार|रेडी) (है|हैं)/i;
const NOT_YET = /\?\s*$|\b(jab|agar|tak)\b|जब|अगर|तक/i;

function saysReady(message: string): boolean {
  return message.split(/(?<=[.!?।\n])/).some((sentence) => READY.test(sentence) && !NOT_YET.test(sentence));
}

const NO_REQUEST: Understood = {
  hasRequest: false,
  askedBy: null,
  summary: "",
  dueSpoken: null,
  blocker: null,
  steps: [],
};

function unreadable(): SarvamError {
  return new SarvamError("Nirvah could not work that out.", true);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

const NOT_ROMAN = /[^\u0000-\u024f\u2000-\u206f]/;
const PARENT_SAID = /\b(mummy|mumma|mum|mom|mama|maa|ma|amma|mother|papa|dad|daddy|baba|appa|father)\b|मम्मी|मम्मा|माँ|मां|अम्मा|पापा|बाबा|डैड/i;

const DEVANAGARI: Record<string, string> = {
  क: "k", ख: "k", ग: "g", घ: "g", च: "c", छ: "c", ज: "j", झ: "j", ट: "t", ठ: "t", ड: "d", ढ: "d", ण: "n",
  त: "t", थ: "t", द: "d", ध: "d", न: "n", प: "p", फ: "p", ब: "b", भ: "b", म: "m", य: "y", र: "r", ल: "l",
  व: "v", श: "s", ष: "s", स: "s",
};

/** The consonants of a word, so that "Rohan" and "रोहन" both become "rn". */
export function skeleton(word: string): string {
  const roman = [...word.normalize("NFD").toLowerCase()].map((letter) => DEVANAGARI[letter] ?? letter).join("");
  return roman
    .replace(/ph|f/g, "p").replace(/w/g, "v").replace(/z/g, "j").replace(/q/g, "k").replace(/x/g, "ks")
    .replace(/[^bcdgjklmnprstvy]/g, "")
    .replace(/(.)\1+/g, "$1")
    .replace(/(?<=.)y$/, "");
}

const OTHER_INDIAN_SCRIPT = /[\u0980-\u0d7f]/;

/** Tamil writes b, d and g with the letters for p, t and k, so names are compared without that difference. */
export function flatSound(word: string): string {
  // From Bengali to Malayalam, each script's block has the same order as Devanagari.
  const devanagari = word.replace(/[\u0980-\u0d7f]/g, (letter) =>
    String.fromCharCode(0x0900 + (letter.charCodeAt(0) % 0x80)));
  return skeleton(devanagari).replace(/g/g, "k").replace(/[js]/g, "c").replace(/d/g, "t").replace(/[bv]/g, "p");
}

// Mother and father in the other languages. Endings are joined on, as in "আম্মুকে". The short words count only on their own or with "ने".
const PARENT_START = /^(मम्मी|पप्पा|अम्मा|बाबा|আম্মু|আব্বু|বাবা|মাকে|মায়ের|મમ્મી|પપ્પા|મમ્મા|ਮੰਮੀ|ਪਾਪਾ|ਡੈਡੀ|அம்மா|அப்பா|అమ్మ|నాన్న|ಅಮ್ಮ|ಅಪ್ಪ|അമ്മ|അച്ഛ|ବୋଉ|ବାପା|ମମି)|^(मा|आई|আই|মা|મા|ਮਾਂ|ମା)$|^आईने$/u;

// The model sometimes leaves these in their own script, or spells them oddly.
const PARENT_NAMES: [RegExp, string][] = [
  [/^(मम्मी|મમ્મી|ਮੰਮੀ|ମମି)$/, "Mummy"], [/^(माँ|मां|ਮਾਂ)$/, "Maa"], [/^(মা|મા|ମା)$/, "Ma"], [/^(आई|आईने)$/, "Aai"],
  [/^(अम्मा|அம்மா|అమ్మ|ಅಮ್ಮ|അമ്മ)$/, "Amma"], [/^(पापा|ਪਾਪਾ)$/, "Papa"], [/^પપ્પા$/, "Pappa"], [/^(बाबा|বাবা)$/, "Baba"],
  [/^(அப்பா|ಅಪ್ಪ)$/, "Appa"], [/^నాన్న$/, "Nanna"], [/^അച്ഛൻ$/, "Achhan"], [/^(ବୋଉ|boue|bau)$/i, "Bou"], [/^ବାପା$/, "Bapa"],
];
const inRomanLetters = (name: string) => PARENT_NAMES.find(([spelling]) => spelling.test(name))?.[1] ?? name;

/** Was this name said? Compares by sound when the recap is not all in Roman letters. */
function wasSpoken(name: string, transcript: string): boolean {
  const native = transcript.split(/[^\p{L}\p{M}]+/u);
  if (PARENT_WORDS.test(name)) return PARENT_SAID.test(transcript) || native.some((word) => PARENT_START.test(word));
  const words = name.toLowerCase().split(/\s+/).filter((word) => word.length > 1);
  if (words.some((word) => transcript.toLowerCase().includes(word))) return true;
  if (!NOT_ROMAN.test(transcript)) return false;
  if (OTHER_INDIAN_SCRIPT.test(transcript)) {
    // "রিয়াকে" is Riya with an ending.
    const sound = flatSound(name.split(/\s+/)[0]);
    return sound !== "" && native.map(flatSound).some((word) => word.startsWith(sound) && word.length - sound.length <= 4);
  }
  const spoken = new Set(transcript.split(/[\s,.;:!?।"']+/).map(skeleton));
  return words.some((word) => spoken.has(skeleton(word)));
}

const FRIEND_WORDS = /^(friend|dost|roommate|classmate|yaar)$/i;

function checkRelation(name: string, fromModel: unknown): Relation {
  if (PARENT_WORDS.test(name)) return "parent";
  if (FAMILY_WORDS.test(name)) return "family";
  if (FRIEND_WORDS.test(name)) return "friend";
  return RELATIONS.find((known) => known === fromModel) ?? "other";
}

export function checkSteps(value: unknown, transcript: string, asker: string, hasBlocker: boolean): DraftStep[] {
  if (!Array.isArray(value)) throw unreadable();
  const byRecipient = new Map<string, DraftStep>();

  for (const raw of value as Record<string, unknown>[]) {
    const to = text(raw?.to).replace(/^(medical|medical store|chemist|pharmacy)$/i, "Medical shop");
    const message = text(raw?.text);
    if (!to || !message) continue;
    // The person who asked hears back at the end, not as a request.
    if (to.toLowerCase() === asker.toLowerCase()) continue;
    if (PLACE_WORDS.test(to)) continue;
    if (IS_SHOP.test(to) && !SHOP_SAID.test(transcript)) continue;
    // A shop has nothing left to do for a thing that is ready.
    if (IS_SHOP.test(to) && saysReady(message)) continue;
    // A person nobody mentioned was made up by the model.
    if (!SHOP_WORDS.test(to) && !wasSpoken(to, transcript)) continue;

    const purpose = raw.purpose === "clear_blocker" && hasBlocker ? "clear_blocker" : "main";
    const key = to.toLowerCase();
    const earlier = byRecipient.get(key);
    // One message per person. The one that clears the blocker is the useful one.
    if (!earlier || (earlier.purpose === "main" && purpose === "clear_blocker")) {
      byRecipient.set(key, { purpose, to, text: message });
    }
  }

  const steps = [...byRecipient.values()];
  // When one person is all it takes to get past the blocker, that is the purpose.
  if (hasBlocker && steps.length === 1 && !SHOP_WORDS.test(steps[0].to)) steps[0].purpose = "clear_blocker";

  return steps
    .sort((a, b) => Number(a.purpose === "clear_blocker") - Number(b.purpose === "clear_blocker"))
    .slice(0, MAX_STEPS);
}

/** "Shanivaar को" becomes "Shanivaar ko". A day in Devanagari is left whole, so this never mixes scripts itself. */
export function romanEnding(due: string): string {
  const roman = due.replace(/से पहले$/, "se pehle").replace(/को$/, "ko").replace(/तक$/, "tak");
  return NOT_ROMAN.test(roman) ? due : roman;
}

const CLOCK = "\\d{1,2}(?:[:.]\\d\\d)?\\s?(?:[ap]\\.?m\\b\\.?|baje)";
const PART = "(?:subah|dopahar|shaam|raat|morning|afternoon|evening|night)";

/**
 * "Monday" becomes "by 4pm Monday" if that was said. The model sometimes leaves out the clock time or the small word,
 * and a last time is not the same as the time itself.
 */
export function wholeDue(due: string, words: string): string {
  if (!due) return due;
  const exact = due.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const said = words.match(new RegExp(
    `\\b(?:(?:by|before|after|until|till)\\s+)?(?:(?:at\\s+)?${CLOCK}\\s+(?:on\\s+)?)?${exact}`
    + `(?:,?\\s+(?:${PART}\\s+)?(?:(?:by|before|after|at)\\s+)?${CLOCK})?(?:\\s+(?:tak|(?:se|ke) (?:pehle|pahle|baad)))?(?![\\p{L}\\p{M}])`, "iu"));
  return said ? said[0] : due;
}

const TELLING = /^(?:tell|inform|message|text|let)\s/i;
const ASKING = /^(?:ask|request)\s/i;
// "Tell Riya about lunch and buy milk" is not finished when Riya knows.
const ONE_MORE_THING = /[,;]? and (?:then |also )?(?:bring|get|buy|send|return|pay|book|collect|pick|submit|finish|complete|fill|give|take|drop|fix|order|print|clean|call)\b/i;

const isNamed = (name: string, words: string) => {
  const first = name.split(/\s+/)[0].toLowerCase();
  return words.toLowerCase().split(/[^\p{L}\p{M}]+/u).includes(first);
};

/**
 * Is the task itself to tell or remind these people? Then the message is the whole job, and what they do next is theirs.
 * "Ask Tushar to fix it" counts only in an ask: in the user's own recap it can be their plan to get help.
 */
export function tellKind(summary: string, people: string[], isAsk = false): Understood["tell"] {
  if (ONE_MORE_THING.test(summary) || people.length === 0 || !people.every((name) => isNamed(name, summary))) return undefined;
  if (/^remind\s/i.test(summary)) return "reminded";
  return TELLING.test(summary) || (isAsk && ASKING.test(summary)) ? "told" : undefined;
}

const TELL = /^(remind|tell|inform|message|msg|text|call|phone|ping)$/i;
const TELL_LATER = /^(bol|bata|keh|kah|yaad|remind|inform|message|msg|call|phone)|^(बोल|बता|कह|याद|फोन|फ़ोन|कॉल|मैसेज)/i;

/** Is every mention of this person in "remind Tanishq" or "Riya ko bolna hai"? Then nobody said that they asked. */
export function onlyToBeTold(name: string, transcript: string): boolean {
  const words = transcript.split(/[^\p{L}\p{M}]+/u).filter(Boolean);
  const [first] = name.split(/\s+/);
  const isName = (word: string) =>
    word.toLowerCase() === first.toLowerCase()
    || (PARENT_WORDS.test(name) && PARENT_WORDS.test(word))
    || (NOT_ROMAN.test(word + first) && skeleton(first) !== "" && skeleton(word) === skeleton(first));
  const mentions = words.flatMap((word, i) => (isName(word) ? [i] : []));
  return mentions.length > 0 && mentions.every((i) => {
    if (TELL.test(words[i - 1] ?? "") || (/^to$/i.test(words[i - 1] ?? "") && TELL.test(words[i - 2] ?? ""))) return true;
    if (!/^(ko|को)$/i.test(words[i + 1] ?? "")) return false;
    const rest = words.slice(i + 2, i + 8);
    const next = rest.findIndex((word) => /^(ko|को)$/i.test(word));
    return rest.slice(0, next < 0 ? undefined : next).some((word) => TELL_LATER.test(word));
  });
}

const SAYS_NOTHING = /^(do|complete|finish|handle)( (the|a|this|that|some))? (tasks?|things?|work|something|it|this|that|what)( (that )?[\p{L}\p{M}' ]*?(asked|wants|wanted|needs|said)( (for|you|me|to do))*)?( (at |by |before |on |for )?(\d|today|tonight|tomorrow|kal|aaj|(sun|mon|tues|wednes|thurs|fri|satur)day).*)?$/iu;

const SOMETHING = /^(bring|get|buy|send|give|take|collect|fetch|pick up) (something|some ?things?|stuff|things?|(an|some) items?)( (for|from|to) [\p{L}\p{M}' ]+?)?( (by|before|on|at|for) [\p{L}\p{M}\d: ]+| today| tonight| tomorrow)?$/iu;

/** "Tell Riya", without what to tell her. "Call Riya" is a whole task. */
function tellsNothing(summary: string): boolean {
  return /^(tell|remind|inform|message)\s+[\p{L}\p{M}]+(\s+(ji|bhai|didi|bhaiya))?(\s+(something|about (it|something)|it|this|that))?$/iu.test(summary);
}

function checkUnderstood(value: unknown, transcript: string, askedBy: string): Understood {
  if (typeof value !== "object" || value === null) throw unreadable();
  const raw = value as Record<string, unknown>;
  if (typeof raw.hasRequest !== "boolean") throw unreadable();
  const asker = raw.askedBy as Record<string, unknown> | null;
  const found = inRomanLetters(text(asker?.name)).replace(/^(my|mera|meri|mere)\s+(?=\S)/i, "").replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());
  // The user's own answer counts for more than the model's guess.
  const name = askedBy || (found && wasSpoken(found, transcript) && !onlyToBeTold(found, transcript) ? found : "");
  const person = name ? { name, relation: checkRelation(name, asker?.relation) } : null;
  // "Mere liye cab book karo" is the user's own wish, whatever the model says.
  if (!name && OWN_WISH.test(transcript)) return NO_REQUEST;
  if (!raw.hasRequest) return askedBy ? { ...NO_REQUEST, hasRequest: true, askedBy: person } : NO_REQUEST;

  // "Homework" or "Do the task Mummy asked for" doesn't say what to do. The app asks.
  const said = text(raw.summary);
  const summary = /\s/.test(said) && !SAYS_NOTHING.test(said) && !SOMETHING.test(said) && !tellsNothing(said) ? said : "";

  const blocker = text(raw.blocker) || null;
  const due = wholeDue(romanEnding(text(raw.dueSpoken)), transcript);
  // Speech arrives partly in Devanagari, and the model may answer in Roman letters.
  const dueWasSpoken = NOT_ROMAN.test(transcript) || transcript.toLowerCase().includes(due.toLowerCase());

  // Someone who asked to be reminded gets the message themselves.
  const askerIsTold = name !== "" && tellKind(summary, [name]) !== undefined;
  // In "yaad dila dena, kal fees bharni hai" the day belongs to the fees, not to the reminder.
  const dayIsNews = due !== "" && new RegExp(`(?:yaad|याद)[^\\p{L}].*${due.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "iu").test(transcript);
  const steps = tellsNothing(said) ? [] : checkSteps(raw.steps, transcript, askerIsTold ? "" : name, blocker !== null)
    .map((step) => ({ ...step, text: cleanReminder(step.text, summary, dayIsNews ? "" : due) }));
  const tell = tellKind(summary, steps.map(({ to }) => to));
  const mentioned = person ? [] : steps.map(({ to }) => to).filter((to) => !IS_SHOP.test(to));
  return {
    hasRequest: true,
    askedBy: person,
    summary,
    dueSpoken: due && dueWasSpoken ? due : null,
    blocker,
    steps,
    ...(tell ? { tell } : {}),
    ...(mentioned.length ? { mentioned } : {}),
  };
}

const GREETING = /^(?:(?:hi+|hey|hello|namaste|namaskar|arre|oye|yaar|dear|suno|नमस्ते|अरे)[\s,!]+)+/i;
const TITLE = "(?:\\s+(?:ji|bhai|bhaiya|didi|uncle|aunty|yaar|जी|भाई|भैया|दीदी))*";
const ABOUT_THEM = "(?!['’]s|\\s+(?:ka|ke|ki|ko|se|ne|is|has|was|का|के|की|को|से|ने)(?![\\p{L}\\p{M}]))";

/** Does a message talk about its own recipient by name? "Riya, kya..." and "Hi Riya, ..." are only greetings. */
function namesRecipient({ to, text: message }: DraftStep): boolean {
  const name = (SHOP_WORDS.test(to) ? to : to.split(/\s+/)[0]).toLowerCase();
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rest = message.replace(GREETING, "");
  // Without a "Hi" in front, only a comma or the like shows that the name is a greeting.
  const end = rest === message ? "\\s*[,!.:\\n–-]" : `(?![\\p{L}\\p{M}])${ABOUT_THEM}`;
  const body = rest.replace(new RegExp(`^${escaped}${TITLE}${end}`, "iu"), "");
  if (new RegExp(`(?<![\\p{L}\\p{M}])${escaped}(?![\\p{L}\\p{M}])`, "iu").test(body)) return true;
  const sound = skeleton(name);
  return sound.length > 1 && body.split(/[^\p{L}\p{M}]+/u).some((word) => NOT_ROMAN.test(word) && skeleton(word) === sound);
}

const TOMORROW = "(?:tomorrow|kal)\\b";
// "by 4 PM tomorrow", "kal shaam 4 baje tak"
const SENDING_TIME = new RegExp(
  `\\s*\\b(?:(?:by|at|before|on)\\s+)?(?:${PART}\\s+)?(?:${CLOCK}|${TOMORROW})(?:\\s+(?:(?:at|by|in the)\\s+)?(?:${PART}|${CLOCK}|${TOMORROW}))*(?:\\s+(?:tak|ko|pe|par|se pehle))?(?![\\p{L}\\p{M}])`, "giu",
);

/**
 * "Remind him to finish it at 4 tomorrow" is sent at that time, so the message can't say "4 PM tomorrow".
 * And nobody said that it is still not done. Asking the model again did not always help, so code takes these out.
 */
export function cleanReminder(text: string, summary: string, dueSpoken: string): string {
  if (!/^remind\s/i.test(summary)) return text;
  const unsaid = text.replace(/\b(abhi )?(tak )?baa?ki hai\b/gi, "yaad dilana hai");
  // "Remind him about the exam at 9 tomorrow" is news, and a last time ("by 4") is worth saying.
  const isWhenToSend = /^remind\s.+?\sto\s/i.test(summary) && dueSpoken && !/\b(by|before|till|until|tak|pehle)\b/i.test(dueSpoken);
  if (!isWhenToSend) return unsaid;
  // "Kal ka test" and "tomorrow's test" are what it is about.
  const cleaned = unsaid.replace(SENDING_TIME, (time, at: number) => (/^('|’|\s+(ka|ki|ke)\b)/i.test(unsaid.slice(at + time.length)) ? time : "")).replace(/\s+([.,?!])/g, "$1").replace(/\s+/g, " ").trim();
  return cleaned.replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());
}

const NOT_DONE = /\b(nahi|nahin|nhi)\b[^.?!]*\b(hua|hui|hue|kiya|kiye|kari|bhara|bhari|diya|di)\b|\b(hasn['’]t|haven['’]t|not (yet )?(done|finished|complete))\b/i;
const TU = /\b(tu|tujhe|tera|teri|tere)\b|\b(bana|bhej|bata|kar|la|le|rakh|bol|dila|lauta|utha|laga|bhar) (de|le)(?=\s*([.?!,]|$))/i;

/** What the model should put right, in words it can act on. The answer is usable even so. */
export function findProblems({ summary, dueSpoken, steps, tell }: Understood): string[] {
  const [, told] = steps.length === 0 ? summary.match(/^(?:tell|remind)\s+(\p{Lu}[\p{L}\p{M}]*)/iu) ?? [] : [];
  const problems = told ? [`The task is to tell ${told} something, but steps is empty. Add one "main" message to ${told}.`] : [];
  problems.push(...steps.flatMap((step) => {
    const found: string[] = [];
    const gendered = step.text.match(GENDERED)?.[0];
    if (gendered) {
      found.push(`The message to ${step.to} says "${gendered}", which shows the user's gender. Reword it without that verb form.`);
    }
    if (tell === "reminded" && NOT_DONE.test(step.text)) {
      found.push(`The message to ${step.to} says that it is not done yet. Nobody said that. Only remind them, without saying whether it is done.`);
    }
    if (TU.test(step.text)) {
      found.push(`The message to ${step.to} speaks to them as "tu", which can sound rude. Use the "tum" form, such as "bana dogi" or "kar do".`);
    }
    if (namesRecipient(step)) {
      found.push(`The message to ${step.to} uses the name "${step.to}", but ${step.to} is the one reading it. Say "tum" or "you" instead.`);
    }
    return found;
  }));
  if (dueSpoken && NOT_ROMAN.test(dueSpoken)) {
    problems.push(`dueSpoken is "${dueSpoken}". Write all of it in Roman letters, by its sound.`);
  }
  return problems;
}

async function ask(transcript: string, askedBy: string, followUp?: ChatMessage[]) {
  const answer = await chatJson(UNDERSTAND_SYSTEM_PROMPT, transcript, "understood", UNDERSTOOD_SCHEMA, followUp);
  const understood = checkUnderstood(answer, transcript, askedBy);
  const problems = findProblems(understood);
  // "Library ki book wapas karni hai" does say what to do. "Kal 4 baje" doesn't, and then the app asks.
  if (understood.hasRequest && !text((answer as { summary?: unknown }).summary) && TO_DO.test(transcript) && transcript.trim().split(/\s+/).length > 4) {
    problems.push("summary is empty. If the recap says what has to be done, write it in one short line in English. If it doesn't, leave it empty.");
  }
  return { answer, understood, problems };
}

/**
 * Never calls Sarvam more than twice, and never waits: a rate limit goes straight to the user.
 * askedBy is the user's own answer to "Who asked you?", when the app had to ask.
 */
export async function understandRecap(transcript: string, askedBy = ""): Promise<Understood> {
  let first: Awaited<ReturnType<typeof ask>>;
  try {
    first = await ask(transcript, askedBy);
  } catch (error) {
    if (error instanceof SarvamError && error.canRetry) return (await ask(transcript, askedBy)).understood;
    throw error;
  }
  if (first.problems.length === 0) return first.understood;

  try {
    const second = await ask(transcript, askedBy, [
      { role: "assistant", content: JSON.stringify(first.answer) },
      { role: "user", content: `Fix only this and return the whole JSON again:\n- ${first.problems.join("\n- ")}` },
    ]);
    // Better words are no use if someone who has to act is left out.
    const keepsAll = first.understood.steps.every(({ to }) => second.understood.steps.some((step) => step.to === to));
    if (second.understood.hasRequest && keepsAll && second.problems.length <= first.problems.length) return second.understood;
  } catch (error) {
    console.error("The second try failed, keeping the first answer.", error);
  }
  // The user reads and can edit every message, so a clumsy one is better than none.
  return first.understood;
}
