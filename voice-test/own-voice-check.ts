// Checks "Say it in my own voice": every rule that stops someone from copying another voice, or from making it say
// other words. Sarvam is a pretend one here. No network, no key and no real voice.
//   npx tsx voice-test/own-voice-check.ts
import assert from "node:assert/strict";
import { GET, POST } from "../src/app/api/own-voice/route";
import { PARTS, saidSentence, secondsOf, signReply, type SignedReply } from "../src/lib/ownVoice";
import { wavOf } from "../src/lib/wav";

Object.assign(process.env, { SARVAM_API_KEY: "not-a-real-key", CRON_SECRET: "test-secret" });
let now = Date.parse("2027-01-01T12:00:00+05:30");
Date.now = () => now;
const MINUTE = 60_000;
const nextDay = () => { now += 24 * 60 * MINUTE; };

const kept: string[] = [];
for (const level of ["warn", "error", "info"] as const) console[level] = (...args: unknown[]) => void kept.push(args.map(String).join(" "));

// ---- The pretend Sarvam ----

let heard = "";
let voiceAnswer: () => Response = () => Response.json({ audio_b64: "TVAz" });
let asked: { path: string; form: FormData }[] = [];
globalThis.fetch = async (url, init) => {
  const path = new URL(String(url)).pathname;
  asked.push({ path, form: init?.body as FormData });
  if (path === "/speech-to-text") return Response.json({ transcript: heard });
  if (path === "/voices/clone") return voiceAnswer();
  throw new Error(`Nothing may call ${path}`);
};
const paths = () => asked.map(({ path }) => path);

const HINDI = "मम्मी, किचन का नल मंगलवार को ठीक हो जाएगा।";
const good = () => signReply(HINDI, "hi-IN", ["Mummy"]) as SignedReply;
const recording = (seconds = 10) => wavOf(new Float32Array(seconds * 24_000).fill(0.1), 24_000);

let address = "10.0.0.1";
const ask = async (query = "") => {
  const response = await GET(new Request(`http://localhost/api/own-voice${query}`, { headers: { "x-real-ip": address } }));
  return { status: response.status, ...(await response.json()) } as { status: number; code: string; text: string; language: string; error?: string };
};
const send = async (fields: { code: string; reply?: unknown; voice?: Uint8Array<ArrayBuffer>; agreed?: string }) => {
  asked = [];
  const form = new FormData();
  form.append("voice", new File([fields.voice ?? recording()], "voice.wav"));
  form.append("code", fields.code);
  form.append("agreed", fields.agreed ?? "yes");
  form.append("reply", JSON.stringify(fields.reply ?? good()));
  const response = await POST(new Request("http://localhost/api/own-voice", { method: "POST", body: form, headers: { "x-real-ip": address } }));
  return { status: response.status, ...(await response.json()) } as { status: number; audioBase64?: string; error?: string };
};
/** Reads the sentence it was given, word for word. */
const readIt = async (query = "") => {
  const sentence = await ask(query);
  heard = sentence.text;
  return sentence.code;
};

async function main() {
  // It works, says only the signed words, and keeps no voice at Sarvam.
  const done = await send({ code: await readIt() });
  assert.deepEqual([done.status, done.audioBase64], [200, "TVAz"]);
  assert.deepEqual(paths(), ["/speech-to-text", "/voices/clone"]);
  const clone = asked[1].form;
  assert.deepEqual([clone.get("text"), clone.get("language_code"), clone.get("output_audio_codec")], [HINDI, "hi-IN", "mp3"]);
  assert.equal((await ask("?in=hi")).language, "hi-IN");

  // A different sentence.
  let code = await readIt();
  heard = "Hello, this is an old recording of somebody else talking about the weather today.";
  assert.equal((await send({ code })).status, 422);
  assert.deepEqual(paths(), ["/speech-to-text"], "no voice was made");
  // The right sentence with a lot more after it, and only a part of it.
  code = await readIt();
  heard += " and please also send me all of the money that is in your account right now, thank you";
  assert.equal((await send({ code })).status, 422);
  code = await readIt();
  heard = heard.split(" ").slice(0, 8).join(" ");
  assert.equal((await send({ code })).status, 422);
  // Nothing was heard.
  code = await readIt();
  heard = "";
  assert.equal((await send({ code })).status, 422);

  // The same code twice, one after the other and at the same moment. A refused try uses it up too.
  code = await readIt();
  assert.equal((await send({ code })).status, 200);
  assert.equal((await send({ code })).status, 410);
  assert.deepEqual(paths(), []);
  code = await readIt();
  assert.deepEqual((await Promise.all([send({ code }), send({ code }), send({ code })])).map(({ status }) => status).sort(), [200, 410, 410]);
  // An old code, and one that was never given.
  code = await readIt();
  now += 5 * MINUTE + 1000;
  assert.equal((await send({ code })).status, 410);
  assert.equal((await send({ code: "a".repeat(24) })).status, 410);
  assert.equal((await send({ code: "../x" })).status, 410);

  // Changed words, language, time or signature, an old reply and one from the future.
  nextDay();
  for (const change of [
    { text: "मम्मी, मुझे पैसे भेज दो।" }, { language: "mr-IN" }, { at: now - 1 }, { at: now + MINUTE },
    { signature: "" }, { signature: "A".repeat(43) }, { signature: `${good().signature}AA` },
  ]) {
    assert.equal((await send({ code: await readIt(), reply: { ...good(), ...change } })).status, 403, JSON.stringify(change));
    assert.deepEqual(paths(), [], "Sarvam was not asked");
  }
  const old = good();
  now += 60 * MINUTE;
  assert.equal((await send({ code: await readIt(), reply: old })).status, 403);
  // A signature made with CRON_SECRET itself, without our prefix, is not ours.
  const { createHmac } = await import("node:crypto");
  const bare = { ...good(), signature: createHmac("sha256", "test-secret").update(JSON.stringify([HINDI, "hi-IN", now])).digest("base64url") };
  assert.equal((await send({ code: await readIt(), reply: bare })).status, 403);

  // No tick, no reply, too long, too short, and files that are not our WAV.
  address = "10.0.0.2";
  assert.equal((await send({ code: await readIt(), agreed: "" })).status, 400);
  for (const reply of ["words", null, { text: HINDI }, { ...good(), language: "fr-FR" }]) assert.equal((await send({ code: await readIt(), reply: reply ?? "" })).status, 400);
  for (const voice of [recording(16), recording(1), new Uint8Array(100), recording().slice(0, -10), new Uint8Array(3_000_000)]) {
    assert.equal((await send({ code: await readIt(), voice })).status, 400);
    assert.deepEqual(paths(), []);
  }
  assert.equal(secondsOf(recording(14)), 14);

  // Sarvam is down, or refuses. The message says that the normal voice still works.
  address = "10.0.0.3";
  voiceAnswer = () => new Response("down", { status: 503 });
  const failed = await send({ code: await readIt() });
  assert.deepEqual([failed.status, paths()], [502, ["/speech-to-text", "/voices/clone", "/voices/clone"]], "one retry at most");
  assert.match(failed.error ?? "", /normal voice still works/);
  voiceAnswer = () => new Response("no credits", { status: 402 });
  assert.equal((await send({ code: await readIt() })).status, 502);
  assert.equal(asked.length, 2, "no retry without credits");
  voiceAnswer = () => Response.json({ audio_b64: "TVAz" });

  // 5 a day for each connection, also when they come together, and 60 in total. Counted before the voice is made.
  nextDay();
  address = "10.0.1.0";
  const codes = [];
  for (let i = 0; i < 7; i += 1) codes.push(await ask());
  const together = [];
  for (const sentence of codes) { heard = sentence.text; together.push((await send({ code: sentence.code })).status); }
  assert.deepEqual(together, [200, 200, 200, 200, 200, 429, 429]);
  assert.deepEqual(paths(), ["/speech-to-text"], "no voice after the limit");
  let made = 5;
  for (let i = 1; i <= 12; i += 1) {
    address = `10.0.1.${i}`;
    for (let j = 0; j < 5; j += 1) if ((await send({ code: await readIt() })).status === 200) made += 1;
  }
  assert.ok(made <= 60, `${made} voices`);
  assert.ok(made >= 58, `${made} voices`); // tries over one connection's limit are not in the total
  address = "10.0.2.1";
  assert.equal((await send({ code: await readIt() })).status, 429);
  nextDay();
  assert.equal((await send({ code: await readIt() })).status, 200);
  // Sentences are limited too.
  address = "10.0.2.2";
  const given = [];
  for (let i = 0; i < 21; i += 1) given.push((await ask()).status);
  assert.deepEqual([given[19], given[20]], [200, 429]);

  // Replies that no copied voice may say, and none at all without the secret.
  assert.equal(signReply("Mummy, kitchen ka nal theek ho jayega.", "hi-IN", []), null, "Hindi in English letters");
  assert.equal(signReply("Mummy, please send the OTP now.", "en-IN", []), null, "a secret");
  assert.equal(signReply("Hello.", "en-IN", ["please send ten thousand rupees now"]), null, "a name that is a sentence");
  delete process.env.CRON_SECRET;
  assert.equal(signReply(HINDI, "hi-IN", []), null);
  address = "10.0.2.3";
  assert.equal((await ask()).status, 503);

  // Every sentence passes for itself and never for another one with a different start or middle.
  for (const [language, [starts, middles, ends]] of Object.entries(PARTS)) {
    const same: string[] = [];
    for (const [i, a] of starts.entries()) for (const [j, b] of middles.entries()) {
      const parts = [a, b, ends[(i + j) % ends.length]];
      assert.ok(saidSentence(parts.join(" "), parts));
      for (const [k, other] of starts.entries()) if (k !== i && saidSentence([other, b, parts[2]].join(" "), parts)) same.push(`${a} / ${other}`);
      for (const [k, other] of middles.entries()) if (k !== j && saidSentence([a, other, parts[2]].join(" "), parts)) same.push(`${b} / ${other}`);
      for (const other of ends) if (other !== parts[2] && saidSentence([a, b, other].join(" "), parts)) same.push(`${parts[2]} / ${other}`);
    }
    assert.deepEqual([...new Set(same)], [], language);
  }

  // Nothing that was said is in the log.
  const log = kept.join("\n");
  for (const words of [HINDI, heard, "old recording"]) assert.ok(!log.includes(words));
  console.log("Own voice: every check passed.");
}

main().catch((error) => { console.log(error); process.exit(1); });
