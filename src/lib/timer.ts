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

/** The value alone, when the whole line QSTASH_TOKEN="..." was copied from the console. */
const setting = (name: "QSTASH_URL" | "QSTASH_TOKEN") =>
  (process.env[name] ?? "").trim().replace(new RegExp(`^(export )?${name}\\s*=\\s*`), "").replace(/^["']|["']$/g, "").trim();

/** False when timers are not set up. Only the live site sets any, because every timer rings there. */
export async function bookAlert(timer: Timer): Promise<boolean> {
  const [url, token] = [setting("QSTASH_URL") || EUROPE, setting("QSTASH_TOKEN")];
  const body = JSON.stringify(timer);
  const signature = signatureOf(body);
  if (process.env.VERCEL_ENV !== "production") return false;
  if (!token || !signature) {
    console.error("Alerts at the exact time are not set up: QSTASH_TOKEN or CRON_SECRET is missing.");
    return false;
  }
  // The number says what to fix: 401 is a wrong token, 404 a wrong address or region.
  const failed = (why: string) => new StoreError(`The alert could not be set (${why}). Try again.`, 502);
  let response: Response;
  try {
    response = await fetch(`${url.replace(/\/+$/, "")}/v2/publish/${APP_URL}${PATH}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Upstash-Not-Before": String(Math.floor(Date.parse(timer.at) / 1000)),
        "Upstash-Forward-X-Nirvah-Signature": signature,
      },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    console.error("QStash did not answer.");
    throw failed("no answer");
  }
  if (!response.ok) {
    console.error(`QStash did not set a timer: ${response.status}`);
    throw failed(String(response.status));
  }
  return true;
}
