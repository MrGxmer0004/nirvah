// Sends one alert to one phone. Server only: it reads the VAPID keys.
import { sendNotification } from "web-push";
import { APP_URL } from "./config";
import { StoreError } from "./store";

/** Where a browser gets its alerts, and the keys that only this browser can read them with. */
export interface PushAddress { endpoint: string; keys: { p256dh: string; auth: string } }
export interface Alert { title: string; body: string; url: string; tag?: string }

// Our server sends requests to this address, so it must be one of the four companies that run push for browsers.
const PUSH_HOSTS = [
  /^(fcm\.googleapis\.com|jmt17\.google\.com)$/, // Google. Chrome's test versions use the second one.
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)+push\.apple\.com$/,
  /^([a-z0-9-]+\.)+notify\.windows\.com$/,
];
const MAX_ENDPOINT = 2000;
const TIMEOUT_MS = 10_000;
// A phone that was off gets the evening alert late, but not the next morning.
const KEEP_TRYING_SECONDS = 3 * 60 * 60;

/** The parts of a browser's subscription we need, or null if we would not send to it. */
export function readPushAddress(value: unknown): PushAddress | null {
  const { endpoint, keys } = (value ?? {}) as Partial<PushAddress>;
  if (typeof endpoint !== "string" || endpoint.length > MAX_ENDPOINT || !URL.canParse(endpoint)) return null;
  const url = new URL(endpoint);
  if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
  if (!PUSH_HOSTS.some((host) => host.test(url.hostname))) return null;
  const bytes = (key: unknown) => (typeof key === "string" && /^[\w-]+=*$/.test(key) ? Buffer.from(key, "base64url").length : 0);
  if (!keys || bytes(keys.p256dh) !== 65 || bytes(keys.auth) !== 16) return null;
  return { endpoint: url.href, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

/** False when the phone has turned alerts off, so this address will never work again. */
export async function sendAlert(address: PushAddress, alert: Alert): Promise<boolean> {
  const [publicKey, privateKey] = [process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY];
  if (!publicKey || !privateKey) throw new StoreError("Phone alerts are not set up yet.", 503);
  try {
    await sendNotification(address, JSON.stringify(alert), {
      vapidDetails: { subject: APP_URL, publicKey, privateKey },
      TTL: KEEP_TRYING_SECONDS,
      urgency: "high", // or a sleeping phone may show it hours later
      timeout: TIMEOUT_MS,
    });
    return true;
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return false;
    // The error itself holds the phone's address, so only its number is logged.
    console.error(`An alert was not sent: ${status ?? "no answer"}.`);
    throw new StoreError("The alert could not be sent. Try again.", 502);
  }
}
