// The rules in understand.ts, with answers that the real model once gave. Uses a pretend Sarvam: no key and no credits.
//   npx tsx evals/understand-check.ts
import assert from "node:assert/strict";
import { whatIsMissing } from "../src/lib/clarify";
import { understandRecap } from "../src/lib/understand";
import { understandAsk } from "../src/lib/understandAsk";

process.env.SARVAM_API_KEY = "not-a-real-key";
console.info = () => {};

let calls: string[] = [];
type Raw = { name?: string; relation?: string; summary?: string; due?: string; blocker?: string; steps?: [string, string][] };

/** What the app makes of each answer in turn. The last one is repeated. */
async function recap(transcript: string, ...answers: Raw[]) {
  calls = [];
  globalThis.fetch = async (_url, options) => {
    calls.push(String(options?.body));
    const { name, relation = "parent", summary = "", due, blocker, steps = [] } = answers[Math.min(calls.length, answers.length) - 1];
    const content = JSON.stringify({
      hasRequest: true, askedBy: name ? { name, relation } : null, summary, dueSpoken: due ?? null, blocker: blocker ?? null,
      steps: steps.map(([to, text]) => ({ purpose: "main", to, text })),
    });
    return Response.json({ choices: [{ finish_reason: "stop", message: { content } }] });
  };
  return understandRecap(transcript);
}
const to = ({ steps }: { steps: { to: string }[] }) => steps.map((step) => step.to);

async function main() {
  const ASK = "Namaste, kya ready ho jayega?";
  assert.deepEqual(to(await recap("मम्मी ने कहा है कि रविवार तक दादी के लिए एक शॉल ले आना।", { name: "Mummy", summary: "Get a shawl for Dadi by Sunday", steps: [["Shop", ASK]] })), []);
  assert.deepEqual(to(await recap("నాన్న ఆదివారం లోపు కరెంట్ బిల్ కట్టమని చెప్పారు.", { name: "Nanna", summary: "Pay the bill by Sunday", steps: [["Current bill office", ASK]] })), []);
  assert.deepEqual(to(await recap("Didi keh rahi thi Sunday subah 11 baje uska parcel le lena.", { name: "Didi", summary: "Collect Didi's parcel", steps: [["Parcel place", ASK]] })), []);
  assert.deepEqual(to(await recap("Mummy ne kaha doodh le aana aur Riya ko bol dena ki khana bana de.", { name: "Mummy", summary: "Get milk and tell Riya to cook", steps: [["Riya", "Kya khana bana dogi?"], ["Doodh wala", ASK]] })), ["Riya"]);
  assert.deepEqual(to(await recap("Dadi ka blouse darzi se silwana hai, Dadi ne bola", { name: "Dadi", summary: "Get Dadi's blouse stitched", steps: [["Tailor shop", ASK]] })), ["Tailor shop"]);
  assert.deepEqual(to(await recap("Papa bahar hain, toh Riya dawai le aaye medical se, Mummy ne bola", { name: "Mummy", summary: "Medicine for Mummy", blocker: "Papa is away", steps: [["Medical", ASK], ["Riya", "Kya dawai le aaogi?"]] })), ["Medical shop", "Riya"]);
  console.log("✓ a shop gets a message only if a shop was mentioned");

  for (const [transcript, name, right] of [["आईने सांगितलंय की बुधवारी डॉक्टरकडे जायचं आहे.", "आई", "Aai"], ["నాన్న బిల్ కట్టమని చెప్పారు.", "నాన్న", "Nanna"], ["അമ്മ പാൽ വാങ്ങാൻ പറഞ്ഞു.", "അമ്മ", "Amma"], ["ବୋଉ କହିଲା ରିଚାର୍ଜ କରିଦେବାକୁ।", "Boue", "Bou"]]) {
    assert.deepEqual((await recap(transcript, { name, summary: "Do the job" })).askedBy, { name: right, relation: "parent" });
  }
  assert.equal((await recap("அம்மா அரிசி வாங்கச் சொன்னாங்க.", { name: "Kainat", relation: "friend", summary: "Buy rice" })).askedBy, null);
  console.log("✓ parents are named in Roman letters, and an invented name is still dropped");

  const riya = await recap("Riya ko bolna hai", { summary: "Tell Riya", steps: [["Riya", "Hey, kya baat hai?"]] });
  assert.deepEqual([riya.summary, to(riya)], ["", []]);
  const something = await recap("Mummy ne kuch laane ko bola tha, kal tak.", { name: "Mummy", summary: "Bring something for Mummy by tomorrow", due: "kal tak" });
  assert.equal(whatIsMissing("", something), "task");
  for (const [transcript, summary, name] of [["Papa ne bola Riya ko call karna", "Call Riya", "Papa"], ["Papa ne bola Riya ko lunch ka bata do", "Tell Riya about lunch", "Papa"], ["Papa ne bola kuch thanda laana", "Bring something cold for Papa", "Papa"]]) {
    assert.equal((await recap(transcript, { name, summary, steps: [["Riya", "Theek hai?"]] })).summary, summary);
  }
  console.log("✓ \"Tell Riya\" and \"Bring something\" make the app ask what");

  const own = await recap("Kal mujhe station jaana hai, mere liye ek cab book kar do na.", { summary: "" });
  assert.equal(own.hasRequest, false);
  assert.equal((await recap("Kal mujhe station jaana hai, mere liye ek cab book kar do na.", { name: "", summary: "Book a cab" })).hasRequest, false);
  console.log("✓ the user's own wish is not a task");

  const BOOK = "Library ki book wapas karni hai Friday tak.";
  assert.equal((await recap(BOOK, { due: "Friday tak" }, { summary: "Return the library book by Friday", due: "Friday tak" })).summary, "Return the library book by Friday");
  await recap("kal 4 baje", { due: "kal 4 baje" });
  assert.equal(calls.length, 1);
  console.log("✓ an empty summary is asked for once more, if the recap does say what to do");

  const nothing = { hasRequest: false, askedBy: null, summary: "", dueSpoken: null, blocker: null, steps: [] };
  assert.equal(whatIsMissing("Mummy ne khaana khaya.", nothing), "nothing");
  assert.equal(whatIsMissing("homework", nothing), "asker");
  assert.equal(whatIsMissing("Mummy ne doodh bola", nothing), "asker");
  console.log("✓ short news is not a task, one bare word is");

  const AYAAN = "Mummy asked me to remind Ayaan about his homework at 4pm.";
  const ayaan = { name: "Mummy", summary: "Remind Ayaan about his homework at 4 PM", due: "at 4pm" };
  const fixed = await recap(AYAAN, { ...ayaan, steps: [["Ayaan", "Mummy ne bola hai ki tumhara homework abhi tak complete nahi hua hai."]] }, { ...ayaan, steps: [["Ayaan", "Hey, homework yaad hai na?"]] });
  assert.equal(fixed.steps[0].text, "Hey, homework yaad hai na?");
  const polite = await recap("Mummy ne kaha Riya ko bol dena ki khana bana de.", { name: "Mummy", summary: "Tell Riya to cook", steps: [["Riya", "Mummy ne kaha hai ki khana bana de."]] }, { name: "Mummy", summary: "Tell Riya to cook", steps: [["Riya", "Kya khana bana dogi?"]] });
  assert.equal(polite.steps[0].text, "Kya khana bana dogi?");
  await recap("Mummy ne kaha Riya ko bol dena ki khana bana do.", { name: "Mummy", summary: "Tell Riya to cook", steps: [["Riya", "Kya khana bana do gi? Nahi toh bata dena."]] });
  assert.equal(calls.length, 1);
  console.log("✓ a message that says it isn't done, or says \"tu\", is written again");

  const fees = await recap("Bua ne kaha Ishita ko yaad dila dena, kal fees bharni hai.", { name: "Bua", summary: "Remind Ishita to pay the fees tomorrow", due: "kal", steps: [["Ishita", "Bua ne bola hai ki kal fees bharni hai. Theek hai?"]] });
  assert.match(fees.steps[0].text, /kal fees/);
  const later = await recap("Bua ne kaha kal Ishita ko fees ka yaad dila dena.", { name: "Bua", summary: "Remind Ishita to pay the fees tomorrow", due: "kal", steps: [["Ishita", "Kal fees bhar dena."]] });
  assert.doesNotMatch(later.steps[0].text, /kal/i);
  console.log("✓ the day of the fees stays in the message, the day of the reminder doesn't");
}

async function asks() {
  const summary = async (words: string, from: string) => {
    globalThis.fetch = async () => Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ sensitive: false, hasRequest: true, summary: from, dueSpoken: null, blocker: null, steps: [] }) } }] });
    return (await understandAsk(words, { name: "Mummy", relation: "parent" }, "Aryan")).summary;
  };
  assert.equal(await summary("Aryan, please fill my form.", "Fill Aryan's form"), "Fill Mummy's form");
  assert.equal(await summary("Aryan, please fill my form.", "Fill Aryan's mother's form"), "Fill Mummy's form");
  assert.equal(await summary("Please fill Aryan's form for my office.", "Fill Aryan's form"), "Fill Aryan's form");
  // A friend's own "my" elsewhere must not turn Aryan's bedroom into the friend's.
  for (const words of ["My friend, I need a lamp for aryans bedroom", "Get my lamp for aryan bedroom", "Mera ek kaam hai, aryan bedroom ke liye lamp", "a lamp in my friend aryan s bedroom", "Mera lamp Aryan ke bedroom mein lagana hai"]) {
    assert.equal(await summary(words, "Get a lamp for Aryan's bedroom"), "Get a lamp for Aryan's bedroom", words);
  }
  for (const wrong of ["Get a plumber for Mummy's bedroom", "Get a plumber for the bedroom"]) {
    for (const words of ["I need a plumber for Aryan's bedroom", "plumber chahiye aryans bedroom ke liye", "Aryan ke bedroom ke liye plumber bula do", "my friend, a plumber for aryan bedroom"]) {
      assert.equal(await summary(words, wrong), "Get a plumber for Aryan's bedroom", words);
    }
    assert.equal(await summary("Aryan, a plumber for my bedroom", "Get a plumber for Mummy's bedroom"), "Get a plumber for Mummy's bedroom");
  }
  for (const words of ["hey aryan fill my form", "Bhai aryan mera form bhar do", "Fill my form Aryan", "Please fill my form, Aryan, by Friday"]) {
    assert.equal(await summary(words, "Fill Aryan's form"), "Fill Mummy's form", words);
  }
  console.log("✓ \"my form\" from Mummy is Mummy's form");
}

main().then(asks).catch((error) => {
  console.log(error);
  process.exitCode = 1;
});
