// Eight made-up cases for buildReply(). Shows each reply next to its facts and saves the MP3s.
//   npx tsx --env-file=.env.local voice-test/replies.ts
import { createHash } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildReply } from "../src/lib/reply";
import { speak } from "../src/lib/speak";
import type { ReplyInput } from "../src/lib/types";

const CASES: { id: string; input: ReplyInput; mustThrow?: boolean }[] = [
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

async function run({ id, input, mustThrow }: (typeof CASES)[number]): Promise<string> {
  const facts = [`\n${id} (${input.askedBy.relation}, ${input.language})`, ...input.confirmedFacts.map((fact) => `  ${fact}`)];
  try {
    const { text, spoken } = await buildReply(input);
    if (mustThrow) {
      process.exitCode = 1;
      return [...facts, `  WRONG: should have thrown, but said: ${text}`].join("\n");
    }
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

void Promise.all(CASES.map(run)).then((results) => console.log(results.join("\n")));
