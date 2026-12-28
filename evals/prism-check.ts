// Is Prism connected to the reply the right way? Uses a pretend Sarvam: no key and no credits.
//   npx tsx evals/prism-check.ts
import assert from "node:assert/strict";
import { buildReply } from "../src/lib/reply";

process.env.SARVAM_API_KEY = "not-a-real-key";
console.error = () => {}; // the safe sentence is expected here

const FACTS = ["Asked for: Water the plants", 'Confirmed: Riya said yes to "Can you water the plants tomorrow?"'];
const GOOD = "Papa, Riya will water the plants tomorrow.";
const BAD = "Papa, the plants have been watered.";
const SAFE = "Papa, Water the plants: it is arranged.";

type Prism = number | "slow" | "down";
let chats: string[] = [];
let checks = 0;

async function reply(texts: string[], scores: Prism[], facts = FACTS) {
  chats = [];
  checks = 0;
  globalThis.fetch = async (url, options) => {
    if (!String(url).endsWith("/v2/systemone")) {
      chats.push(String(options?.body));
      const text = texts[Math.min(chats.length, texts.length) - 1];
      return Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ text }) } }] });
    }
    const score = scores[Math.min(++checks, scores.length) - 1];
    if (score === "down") return new Response("{}", { status: 503 });
    if (score === "slow") await new Promise((done) => setTimeout(done, 6000));
    return Response.json({ answers: { claims: { type: "noul", noul: score } } });
  };
  return (await buildReply({ askedBy: { name: "Papa", relation: "parent" }, language: "en-IN", confirmedFacts: facts })).text;
}

async function main() {
  assert.equal(await reply([GOOD], [0.1]), GOOD);
  assert.deepEqual([chats.length, checks], [1, 1]);
  console.log("✓ passes: one reply, one check");

  assert.equal(await reply([BAD, GOOD], [0.9, 0.1]), GOOD);
  assert.deepEqual([chats.length, checks], [2, 2]);
  assert.match(chats[1], /no Confirmed line shows/);
  console.log("✓ flagged once, then fine: the second reply is used, and the model is told why");

  await reply([BAD, GOOD], [0.68, 0.1]);
  assert.equal(chats.length, 2);
  await reply([GOOD], [0.679]);
  assert.equal(chats.length, 1);
  console.log("✓ the first reply is written again from 0.68, and not just below it");

  assert.equal(await reply([BAD, GOOD], [0.9, 0.72]), GOOD);
  assert.deepEqual([chats.length, checks], [2, 2]);
  console.log("✓ a rewrite between 0.68 and 0.764 is kept");

  assert.equal(await reply([BAD], [0.9, 0.764]), SAFE);
  assert.deepEqual([chats.length, checks], [2, 2]);
  console.log("✓ a rewrite at 0.764 or more: the safe sentence, which is not checked");

  assert.equal(await reply(["I have watered everything.", GOOD], [0.72]), GOOD);
  assert.equal(await reply(["", GOOD], [0.72]), GOOD);
  console.log("✓ the higher limit also counts when the first reply failed for another reason");

  const started = Date.now();
  assert.equal(await reply([GOOD], ["slow"]), GOOD);
  assert.ok(Date.now() - started < 4500);
  console.log("✓ too slow: the reply goes ahead after 4 seconds");

  assert.equal(await reply([GOOD], ["down"]), GOOD);
  assert.equal(chats.length, 1);
  console.log("✓ down: the reply goes ahead");

  await reply(["I have watered everything.", GOOD], [0.1]);
  assert.deepEqual([chats.length, checks], [2, 1]);
  console.log("✓ a reply that breaks our own rules never reaches Prism");

  assert.equal(await reply([BAD], [0.9], ["Asked for: Water the plants", "Confirmed: the user has done it themselves"]), BAD);
  assert.deepEqual([chats.length, checks], [1, 0]);
  console.log("✓ a task the user did alone is not checked by Prism");

  assert.equal(await reply([BAD], [0.9], ["Asked for: Tell Nikhil", "Confirmed: the user has told Nikhil"]), "Papa, Nikhil has been told.");
  assert.deepEqual([chats.length, checks], [0, 0]);
  console.log("✓ our own fixed sentence for telling someone is not checked");
}

main().then(() => process.exit(), (error) => {
  console.error = console.log;
  console.log(error);
  process.exit(1);
});
