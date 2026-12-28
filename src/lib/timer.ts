// Rings our own server at one moment, through Upstash QStash. Our free hosting plan can only do that once a day. Server only.
import { createHmac, timingSafeEqual } from "node:crypto";
import { APP_URL } from "./config";
import { StoreError } from "./store";

const EUROPE = "https://qstash-eu-central-1.upstash.io"; // where QStash accounts are, unless QSTASH_URL says so
const PATH = "/api/jobs/on-time";
const FURTHEST_MS = 6.5 * 24 * 60 * 60 * 1000; // the free plan holds a message for 7 days
const TIMEOUT_MS = 10_000;

/** No names and no words of the task: a hashed phone key, a random id and a time. */
export interface Timer { phone: string; id: string; at: string }

export function canBook(at: string): boolean {
  const wait = Date.parse(at) - Date.now();
  return wait > 0 && wait <= FURTHEST_MS;
}

/** Only our server can make this, so a stranger can't ring a timer. */
export function signatureOf(body: string): string | null {
  const secret = process.env.CRON_SECRET;
  return secret ? createHmac("sha256", secret).update(`on-time ${body}`).digest("hex") : null;
}

export function isOurs(body: string, signature: string | null): boolean {
  const [ours, given] = [Buffer.from(signatureOf(body) ?? ""), Buffer.from(signature ?? "")];
  return ours.length > 0 && ours.length === given.length && timingSafeEqual(ours, given);
}

/** False when timers are not set up. Only the live site sets any, because every timer rings there. */
export async function bookAlert(timer: Timer): Promise<boolean> {
  const { QSTASH_TOKEN, QSTASH_URL, VERCEL_ENV } = process.env;
  const body = JSON.stringify(timer);
  const signature = signatureOf(body);
  if (VERCEL_ENV !== "production") return false;
  if (!QSTASH_TOKEN || !signature) {
    console.error("Alerts at the exact time are not set up: QSTASH_TOKEN or CRON_SECRET is missing.");
    return false;
  }
  const failed = new StoreError("The alert could not be set. Try again.", 502);
  let response: Response;
  try {
    response = await fetch(`${(QSTASH_URL || EUROPE).replace(/\/+$/, "")}/v2/publish/${APP_URL}${PATH}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${QSTASH_TOKEN}`,
        "Content-Type": "application/json",
        "Upstash-Not-Before": String(Math.floor(Date.parse(timer.at) / 1000)),
        "Upstash-Forward-X-Nirvah-Signature": signature,
      },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    console.error("QStash did not answer.");
    throw failed;
  }
  if (!response.ok) {
    console.error(`QStash did not set a timer: ${response.status}`);
    throw failed;
  }
  return true;
}
