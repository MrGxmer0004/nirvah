// Checks the rules for the reply with a made-up model. No key, no network and no credits needed.
//   npx tsx voice-test/reply-check.ts
import assert from "node:assert/strict";
import { buildReply } from "../src/lib/reply";
import type { Asker, LanguageCode } from "../src/lib/types";

process.env.SARVAM_API_KEY = "not-a-real-key";
console.error = () => {}; // the safe sentence is expected here

const ALONE = "Confirmed: the user has done it themselves";
const HELPER = 'Confirmed: कबीर said yes to "Kya Sunday ko दादी ka chashma le aaoge?"';
const GLASSES = "Collect grandmother's glasses from the shop on Sunday";

let prompts: string[] = [];

/** The model gives these answers in turn, and then repeats the last one. */
async function reply(askedBy: Asker, topic: string, fact: string, answers: object[], language: LanguageCode = "hi-IN") {
  prompts = [];
  globalThis.fetch = async (url, options) => {
    if (String(url).endsWith("/v2/systemone")) return Response.json({ answers: {} }); // Prism has its own test
    prompts.push(String(options?.body));
    const content = JSON.stringify(answers[Math.min(prompts.length, answers.length) - 1]);
    return Response.json({ choices: [{ finish_reason: "stop", message: { content } }] });
  };
  return buildReply({ askedBy, language, confirmedFacts: [`Asked for: ${topic}`, fact] });
}

async function main() {
  const people: { asker: Asker; roman: string; spoken: string }[] = [
    { asker: { name: "दादी", relation: "family" }, roman: "Dadi", spoken: "दादी" },
    { asker: { name: "नानी", relation: "family" }, roman: "Nani", spoken: "नानी" },
    { asker: { name: "Dadi", relation: "family" }, roman: "Dadi", spoken: "दादी" },
    { asker: { name: "Nani", relation: "family" }, roman: "Nani", spoken: "नानी" },
    { asker: { name: "Mummy", relation: "parent" }, roman: "Mummy", spoken: "मम्मी" },
  ];
  for (const { asker, roman, spoken } of people) {
    for (const fact of [ALONE, HELPER]) {
      const [text, copy] = fact === ALONE
        ? ["aapka chashma dukaan se le aaye hain.", "आपका चश्मा दुकान से ले आए हैं।"]
        : ["Kabir Sunday ko aapka chashma le aayega.", "कबीर संडे को आपका चश्मा ले आएगा।"];
      const good = { roman: `${roman}, ${text}`, devanagari: `${spoken}, ${copy}` };
      assert.deepEqual(await reply(asker, GLASSES, fact, [good]), { text: `${asker.name}, ${text}`, spoken: `${spoken}, ${copy}` });
      assert.equal(prompts.length, 1);
      // The cause of the bug: one name in Devanagari made the model mix the two scripts.
      const { messages } = JSON.parse(prompts[0]);
      assert.match(messages[0].content, new RegExp(`one short spoken reply to ${roman},`));
      assert.doesNotMatch(messages[1].content, /\p{Script=Devanagari}/u);
      if (fact === HELPER) assert.match(messages[1].content, /Confirmed: Kabeer said yes to "Kya Sunday ko dadi ka/);

      // Older people never hear "tum", and a mixed copy is never spoken.
      for (const bad of [
        { roman: `${roman}, tumhara chashma le aaye hain.`, devanagari: `${spoken}, तुम्हारा चश्मा ले आए हैं।` },
        { roman: `${roman}, aapka chashma le aaye hain.`, devanagari: `${spoken}, aapका चश्मा ले आए हैं।` },
      ]) {
        const safe = await reply(asker, GLASSES, fact, [bad]);
        assert.equal(prompts.length, 2, "one retry at most");
        assert.equal(safe.text, `${asker.name}, aapne jo kaam kaha tha, ${fact === ALONE ? "woh ho gaya hai." : "uska intezaam ho gaya hai."}`);
        assert.equal(safe.spoken, `${spoken}, आपने जो काम कहा था, ${fact === ALONE ? "वह हो गया है।" : "उसका इंतज़ाम हो गया है।"}`);
      }
    }
  }

  // The user pressed "I've done it". Nobody said that the form has reached Rohan.
  const rohan: Asker = { name: "Rohan", relation: "friend" };
  const done = { roman: "Rohan, tumhare form ka kaam ho gaya hai.", devanagari: "रोहन, तुम्हारे फ़ॉर्म का काम हो गया है।" };
  for (const topic of ["Fill Rohan's form and give it back to him", "Fill the form, then return it"]) {
    for (const wrong of [
      "tumhara form fill karke de diya hai.", "form fill karke return kar diya hai.", "tumhara form bhar ke lauta diya hai.",
      "form fill ho gaya aur tumhe mil gaya hai.", "form bharke wapas kar diya hai.",
    ]) {
      const fixed = await reply(rohan, topic, ALONE, [{ roman: `Rohan, ${wrong}`, devanagari: "रोहन, तुम्हारा फ़ॉर्म भर के दे दिया है।" }, done]);
      assert.equal(fixed.text, done.roman, wrong);
      assert.equal(prompts.length, 2, wrong);
    }
    const english = await reply(rohan, topic, ALONE, [{ text: "Rohan, your form has been filled and given to you." }, { text: "Rohan, your form is done." }], "en-IN");
    assert.equal(english.text, "Rohan, your form is done.");
  }
  // A plumber agreed on the phone. The price is said in Hindi, and the day keeps its spelling.
  const mummy: Asker = { name: "Mummy", relation: "parent" };
  const mein = { roman: "Mummy, Ramesh Mangalvaar ko tap theek kar dega, ₹300 mein.", devanagari: "मम्मी, रमेश मंगलवार को टैप ठीक कर देगा, ₹300 में।" };
  const agreed = await reply(mummy, "Fix the kitchen tap", 'Confirmed: Ramesh said yes to "Fix the kitchen tap, मंगलवार 11 AM, ₹300"', [
    { roman: "Mummy, Ramesh Mangalvaar ko tap theek kar dega for ₹300.", devanagari: "मम्मी, रमेश मंगलवार को टैप ठीक कर देगा फॉर ₹300." }, mein,
  ]);
  assert.equal(agreed.text, mein.roman);
  assert.equal(prompts.length, 2);
  assert.ok(JSON.stringify(prompts[0]).includes("Mangalvaar 11 AM"));
  // Friends hear "tum", never "tu" or "tera", in the words and in the voice.
  for (const tu of [
    { roman: "Rohan, tera form bhar diya hai.", devanagari: "रोहन, तुम्हारा फ़ॉर्म भर दिया है।" },
    { roman: "Rohan, tumhara form bhar diya hai.", devanagari: "रोहन, तेरा फ़ॉर्म भर दिया है।" },
  ]) {
    const tum = { roman: "Rohan, tumhara form bhar diya hai.", devanagari: "रोहन, तुम्हारा फ़ॉर्म भर दिया है।" };
    assert.deepEqual(await reply(rohan, "Fill Rohan's form", ALONE, [tu, tum]), { text: tum.roman, spoken: tum.devanagari });
    assert.equal(prompts.length, 2);
    assert.match(prompts[0], /Say tum, never tu/);
  }
  // Returning it was the whole task here, so that may be said. That it was given "to you" may not.
  const book = { roman: "Rohan, tumhari kitaab library ko lauta di hai.", devanagari: "रोहन, तुम्हारी किताब लाइब्रेरी को लौटा दी है।" };
  assert.equal((await reply(rohan, "Return Rohan's book to the library", ALONE, [book])).text, book.roman);
  const toYou = { roman: "Rohan, tumhe notes de diye hain.", devanagari: "रोहन, तुम्हें नोट्स दे दिए हैं।" };
  assert.equal((await reply(rohan, "Return Rohan's notes", ALONE, [toYou])).text, "Rohan, tumne jo kaam kaha tha, woh ho gaya hai.");

  console.log("All reply checks passed.");
}

void main();
