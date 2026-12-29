// Makes the keys for reminders and adds them to .env.local. It only says their names, never their values.
//   node scripts/make-keys.mjs
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { generateVAPIDKeys } from "web-push";

const FILE = ".env.local";
const NAMES = ["NEXT_PUBLIC_VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "CRON_SECRET"];

const saved = existsSync(FILE) ? readFileSync(FILE, "utf8") : "";
const there = NAMES.filter((name) => new RegExp(`^${name}=.`, "m").test(saved));
if (there.length > 0) {
  // New keys would silently end the reminders of every phone that uses the old ones.
  console.log(`Nothing was changed. ${FILE} already has: ${there.join(", ")}`);
  process.exit(1);
}

const { publicKey, privateKey } = generateVAPIDKeys();
const values = [publicKey, privateKey, randomBytes(32).toString("hex")];
const lines = NAMES.map((name, index) => `${name}=${values[index]}\n`).join("");
appendFileSync(FILE, `${saved && !saved.endsWith("\n") ? "\n" : ""}\n# Reminders\n${lines}`, { mode: 0o600 });
console.log(`Added to ${FILE}: ${NAMES.join(", ")}`);
