// Checks the code beside an ask, which is the same for every ask from one phone. Needs no key:  npx tsx voice-test/phone-code-check.ts
import assert from "node:assert/strict";
import { isOtherPhone } from "../src/lib/asks";
import { addAsk, answerAsk, createOwner, listAsks } from "../src/lib/store";

const MUMMYS = "a1".repeat(20);
const FRIENDS = "b2".repeat(20);

async function main() {
  const { ownerKey, askCode } = await createOwner("Aryan");
  const send = async (name: string, phone?: string, to = askCode) => {
    await new Promise((done) => setTimeout(done, 3)); // so that no two are from the same moment
    return addAsk(to, { from: { name, relation: "parent" }, language: "en-IN", text: "Bring milk", suggestedAt: null, tellMe: true }, phone);
  };
  const seen = async () => {
    const asks = (await listAsks(ownerKey)).reverse();
    return { asks, warned: asks.map((ask) => isOtherPhone(ask, asks)) };
  };

  await send("Mummy", MUMMYS);
  await send("mummy ", MUMMYS);
  await send("Mummy", FRIENDS);
  await send("Rohan", FRIENDS);
  let { asks, warned } = await seen();
  assert.match(asks[0].phoneCode ?? "", /^\d{4}$/);
  assert.equal(asks[0].phoneCode, asks[1].phoneCode);
  assert.notEqual(asks[0].phoneCode, asks[2].phoneCode);
  assert.deepEqual(warned, [false, false, true, false]);
  assert.ok(!JSON.stringify(asks).includes(MUMMYS), "the phone's own secret is never saved");

  // Whoever got a yes is the one who is known, even if someone else used the name first.
  const mixed = await createOwner("Aryan");
  await send("Mummy", FRIENDS, mixed.askCode);
  await send("Mummy", MUMMYS, mixed.askCode);
  const list = (await listAsks(mixed.ownerKey)).reverse();
  await answerAsk(mixed.ownerKey, list[1].id, { action: "change_time", promisedAt: new Date(Date.now() + 86_400_000).toISOString() });
  const after = (await listAsks(mixed.ownerKey)).reverse();
  assert.deepEqual(after.map((ask) => isOtherPhone(ask, after)), [true, false]);
  assert.notEqual(after[1].phoneCode, asks[0].phoneCode, "another user sees another code for the same phone");

  // No code at all is also not Mummy's code.
  await send("Mummy");
  ({ asks, warned } = await seen());
  assert.equal(asks[4].phoneCode, undefined);
  assert.equal(warned[4], true);
  console.log("All phone code checks passed.");
}

main();
