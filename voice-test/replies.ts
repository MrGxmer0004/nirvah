// Made-up cases for buildReply() on the real model. Shows each reply next to its facts and saves the MP3s.
//   npx tsx --env-file=.env.local voice-test/replies.ts            all of them
//   npx tsx --env-file=.env.local voice-test/replies.ts family     only the ones with "family" in the name
// For the rules alone, without a key: voice-test/reply-check.ts
import { createHash } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildReply } from "../src/lib/reply";
import { speak } from "../src/lib/speak";
import type { ReplyInput } from "../src/lib/types";

interface Case { id: string; input: ReplyInput; mustThrow?: boolean; silent?: boolean; mustNotSay?: RegExp }

const ALONE = "Confirmed: the user has done it themselves";

// The names people really type, for a task the user did alone and for one a helper agreed to.
const FAMILY: Case[] = [["दादी", "family"], ["नानी", "family"], ["Dadi", "family"], ["Nani", "family"], ["Mummy", "parent"]].flatMap(
  ([name, relation], i) => [ALONE, 'Confirmed: Kabir said yes to "Kya Sunday ko dukaan se chashma le aaoge?"'].map((fact) => ({
    id: `family-${i + 1}-${fact === ALONE ? "alone" : "helper"}`,
    silent: i > 0,
    mustNotSay: /\btum|तुम|jo kaam kaha tha/i, // the last one is the safe sentence
    input: {
      askedBy: { name, relation: relation as "family" | "parent" },
      language: "hi-IN" as const,
      confirmedFacts: ["Asked for: Collect the glasses from the shop on Sunday", fact],
    },
  })),
);

const CASES: Case[] = [
  ...FAMILY,
  ...(["hi-IN", "en-IN"] as const).map((language) => ({
    // The user only pressed "I've done it", so the reply may not say that Rohan already has the form.
    id: `form-${language}`,
    silent: true,
    mustNotSay: /\b(de|lauta) di|mil ga|wapas|return|given|back|jo kaam kaha tha/i,
    input: {
      askedBy: { name: "Rohan", relation: "friend" as const },
      language,
      confirmedFacts: ["Asked for: Fill Rohan's form and give it back to him", ALONE],
    },
  })),
  {
    id: "1-mummy-medicine",
    input: {
      askedBy: { name: "Mummy", relation: "parent" },
      language: "hi-IN",
      confirmedFacts: [
        "Asked for: BP medicine refill before Saturday",
        'Confirmed: Medical shop said yes to "Namaste, Mummy ki BP ki dawai ka refill chahiye, Saturday se pehle. Kya ready ho jayegi?"',
        'Confirmed: Riya said yes to "Papa bahar hain. Kya Saturday se pehle medical se Mummy ki dawai la sakti ho?"',
      ],
    },
  },
  {
    id: "2-papa-glasses",
    input: {
      askedBy: { name: "Papa", relation: "parent" },
      language: "hi-IN",
      confirmedFacts: [
        "Asked for: Collect Papa's glasses by Tuesday",
        'Confirmed: Kabir said yes to "Kya Tuesday tak chashme wale se Papa ka chashma le aaoge?"',
      ],
    },
  },
  {
    id: "3-sister-charger",
    input: {
      askedBy: { name: "Meera", relation: "family" },
      language: "hi-IN",
      confirmedFacts: [
        "Asked for: Send Meera's laptop charger by Sunday",
        'Confirmed: Neha said yes to "Kya Sunday ko Meera ka charger uske hostel pahucha dogi?"',
      ],
    },
  },
  {
    // Aman gives the notes to the user, who gives them to Rohan.
    id: "4-friend-notes",
    input: {
      askedBy: { name: "Rohan", relation: "friend" },
      language: "hi-IN",
      confirmedFacts: [
        "Asked for: Return Rohan's notes on Monday",
        'Confirmed: Aman said yes to "Rohan ke notes tere paas hain na? Monday se pehle mujhe de dega?"',
      ],
    },
  },
  {
    id: "5-friend-english",
    input: {
      askedBy: { name: "Sara", relation: "friend" },
      language: "en-IN",
      confirmedFacts: [
        "Asked for: Book the badminton court for Friday evening",
        'Confirmed: Dev said yes to "Can you book the badminton court for Friday evening?"',
      ],
    },
  },
  {
    // The app's other kind of fact: nobody had to be asked.
    id: "6-friend-done-alone",
    input: {
      askedBy: { name: "Zoya", relation: "friend" },
      language: "hi-IN",
      confirmedFacts: ["Asked for: Return Zoya's book to the library", "Confirmed: the user has done it themselves"],
    },
  },
  {
    id: "7-nothing-confirmed",
    mustThrow: true,
    input: {
      askedBy: { name: "Mummy", relation: "parent" },
      language: "hi-IN",
      confirmedFacts: ["Asked for: BP medicine refill before Saturday"],
    },
  },
  {
    // Family, but older than the user: "aap", where Meera hears "tum".
    id: "8-nani-radio",
    input: {
      askedBy: { name: "Nani", relation: "family" },
      language: "hi-IN",
      confirmedFacts: [
        "Asked for: Get Nani's radio repaired by Thursday",
        'Confirmed: Vikram said yes to "Kya Thursday tak Nani ka radio theek karwa ke unke ghar de aaoge?"',
      ],
    },
  },
];

async function run({ id, input, mustThrow, silent, mustNotSay }: Case): Promise<string> {
  const facts = [`\n${id} (${input.askedBy.relation}, ${input.language})`, ...input.confirmedFacts.map((fact) => `  ${fact}`)];
  try {
    const { text, spoken } = await buildReply(input);
    if (mustThrow) {
      process.exitCode = 1;
      return [...facts, `  WRONG: should have thrown, but said: ${text}`].join("\n");
    }
    if (mustNotSay?.test(text + spoken)) {
      process.exitCode = 1;
      facts.push("  WRONG: this one may not say that");
    }
    if (silent) return [...facts, `  SHOWN:  ${text}`, `  SPOKEN: ${spoken}`].join("\n");
    // The name holds a mark of the text, so only a changed reply is spoken again.
    const mark = createHash("sha1").update(spoken).digest("hex").slice(0, 6);
    const file = `reply-${id}-${mark}.mp3`;
    const path = join(__dirname, file);
    if (!existsSync(path)) writeFileSync(path, Buffer.from(await speak(spoken, input.language), "base64"));
    return [...facts, `  SHOWN:  ${text}`, `  SPOKEN: ${spoken}`, `  ${text.length} characters, ${file}`].join("\n");
  } catch (error) {
    if (!mustThrow) process.exitCode = 1;
    return [...facts, `  ${mustThrow ? "OK, threw" : "FAILED"}: ${error instanceof Error ? error.message : error}`].join("\n");
  }
}

const [only = ""] = process.argv.slice(2);
void Promise.all(CASES.filter(({ id }) => id.includes(only)).map(run)).then((results) => console.log(results.join("\n")));
