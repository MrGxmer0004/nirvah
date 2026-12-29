// When Dictate hears the user, and when Saaras does. No network, no key and no credits.
//   npx tsx voice-test/dictate-check.ts
import assert from "node:assert/strict";
import { POST } from "../src/app/api/transcribe/route";

process.env.SARVAM_API_KEY = "not-a-real-key";
const CLEAN = "Mummy ne Sunday ko dawai laane ko bola.";
const HEARD = "Mummy ne Saturday, nahi nahi, Sunday ko dawai laane ko bola.";

const logged: string[] = [];
for (const level of ["log", "warn", "error", "info"] as const) {
  const print = console[level];
  console[level] = (...args: unknown[]) => {
    logged.push(args.join(" "));
    if (level === "log") print(...args);
  };
}

type Answer = () => Response | Promise<Response>;
const says = (text: string): Answer => () => Response.json({ text, transcript: text, language_code: "hi-IN" });
const down: Answer = () => Response.json({}, { status: 503 });
/** As fetch does when the time given to it is over. */
const slow: Answer = () => { throw new DOMException("too slow", "TimeoutError"); };

let asked: { path: string; mode: string; words: boolean }[] = [];
let waits: number[] = [];
const timeout = AbortSignal.timeout.bind(AbortSignal);
AbortSignal.timeout = (ms) => { waits.push(ms); return timeout(ms); };

async function hear(kind: string | null, dictate: Answer, saaras: Answer) {
  asked = [];
  waits = [];
  globalThis.fetch = async (url, options) => {
    const form = options?.body as FormData;
    const { pathname } = new URL(String(url));
    asked.push({ path: pathname, mode: String(form.get("mode")), words: form.has("vocabulary") });
    return pathname === "/v2/dictate" ? dictate() : saaras();
  };
  const form = new FormData();
  form.append("file", new File([new Uint8Array(100)], "recap"));
  if (kind) form.append("kind", kind);
  const response = await POST(new Request("https://test.invalid", { method: "POST", body: form }));
  return { status: response.status, ...((await response.json()) as { transcript?: string; error?: string }) };
}
const paths = () => asked.map(({ path }) => path);

async function main() {
  for (const [kind, mode] of [["message", "translit"], ["recap", "codemix"]]) {
    // It works: Saaras is not asked, and no saved names are sent.
    assert.equal((await hear(kind, says(CLEAN), says(HEARD))).transcript, CLEAN);
    assert.deepEqual(asked, [{ path: "/v2/dictate", mode, words: false }]);
    assert.deepEqual(waits, [10_000]);

    // It fails, is empty, is slow, or answers with something strange: the same recording goes to Saaras.
    for (const broken of [down, says(""), says("  "), slow, () => Response.json({}), () => new Response("not JSON")]) {
      assert.equal((await hear(kind, broken, says(HEARD))).transcript, HEARD);
      assert.deepEqual(paths(), ["/v2/dictate", "/speech-to-text"]);
      assert.equal(asked[1].mode, mode);
    }

    // Both fail: a sentence the user can read, and Saaras is tried twice at most.
    const failed = await hear(kind, down, down);
    assert.equal(failed.status, 502);
    assert.ok(failed.error);
    assert.deepEqual(paths(), ["/v2/dictate", "/speech-to-text", "/speech-to-text"]);
    assert.ok(waits.reduce((all, ms) => all + ms) < 60_000, "all of it fits in maxDuration");
    // Silence is not an error.
    assert.deepEqual(await hear(kind, says(""), says("")), { status: 200, transcript: "", languageCode: "hi-IN" });
  }

  // The ask page, a name and anything unknown stay with Saaras, as before.
  for (const [kind, mode] of [[null, "codemix"], ["constructor", "codemix"]] as const) {
    assert.equal((await hear(kind, says(CLEAN), says(HEARD))).transcript, HEARD);
    assert.deepEqual(asked, [{ path: "/speech-to-text", mode, words: false }]);
  }
  assert.equal((await hear("name", says(CLEAN), says("नानी।"))).transcript, "नानी");
  assert.deepEqual(asked, [{ path: "/speech-to-text", mode: "transcribe", words: false }]);

  assert.ok(logged.includes("Heard by Dictate.") && logged.includes("Heard by Saaras."));
  assert.ok(!logged.some((line) => /Mummy|dawai|नानी/.test(line)), "the words are never logged");
  console.log("All Dictate checks passed.");
}

void main();
