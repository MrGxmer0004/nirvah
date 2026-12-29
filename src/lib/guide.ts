// "Find out how": what the screen and the server both know.

/** The answer from the web. Text only, and every link has been checked by our code. */
export interface GuideAnswer {
  sure: boolean;
  steps: string[];
  papers: string[];
  where: string;
  sources: { title: string; link: string; site: string }[];
}
export type GuideView = { status: "working" } | { status: "failed" } | { status: "ready"; answer: GuideAnswer };

/** After this, the screen and the server both give up. */
export const GUIDE_MS = 90_000;
export const MAX_GUIDE_TASK = 300;

const SECRET = /\b(otp|password|passcode|cvv|upi pin)\b|\bpin\b(?! ?code)|ओटीपी|पासवर्ड/i;
/** About a code or a password. Nirvah looks up nothing for those. */
export const isSecret = (words: string) => SECRET.test(words);

const HOME = /\b(?:flat|house|plot|door|block|sector|street|gali|lane|floor|h\.? ?no)\b\.? ?(?:no\.?|number)? ?[a-z]?[-/]?\d[\w/-]*/gi;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)*/g;
const LONG_NUMBER = /(?<![\d₹])\+?\d(?:[\s-]?\d){4,}/g; // phones, PIN codes and ID numbers, but never a year

/** The task without the people in it, phone numbers and addresses. Everything else stays as it is. */
export function withoutPeople(task: string, names: string[]): string {
  const safe = (words: string[]) => words.filter((word) => word.length > 1).sort((a, b) => b.length - a.length).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const hide = (text: string, words: string[], flags: string) =>
    safe(words) ? text.replace(new RegExp(`(?<![\\p{L}\\p{M}])(?:${safe(words)})(?![\\p{L}\\p{M}])`, flags), "someone") : text;
  const full = names.map((name) => name.trim());
  // "Rohan Sharma" is also hidden as "Rohan". The "shop" of "Medical shop" is not a name, so it stays.
  const parts = full.flatMap((name) => name.split(/\s+/)).filter((part) => !/^[a-z]/.test(part));
  const named = hide(hide(task, full, "giu"), parts, "gu");
  return named
    .replace(EMAIL, "").replace(HOME, "").replace(LONG_NUMBER, "")
    .replace(/\bsomeone(?: someone)+\b/g, "someone")
    .replace(/\s+/g, " ")
    .trim();
}

const line = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim().slice(0, max) : "";
const lines = (value: unknown, count: number, max: number) =>
  Array.isArray(value) ? value.map((one) => line(one, max)).filter(Boolean).slice(0, count) : [];

/** The site a link goes to, or null when the link must not be shown. */
export function siteOf(link: string): string | null {
  try {
    const { protocol, hostname, username, password, port } = new URL(link);
    // A name with letters at the end: never a bare number, "localhost" or a name with a sign-in hidden in front of it.
    if (protocol !== "https:" || username || password || port || !/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]+$/.test(hostname)) return null;
    return hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** What the agent wrote, checked again by us. Null when there is nothing to show. */
export function readGuide(output: unknown): GuideAnswer | null {
  const given = (output && typeof output === "object" ? output : {}) as Record<string, unknown>;
  const steps = lines(given.steps, 5, 300);
  if (steps.length === 0) return null;
  const sources: GuideAnswer["sources"] = [];
  for (const one of Array.isArray(given.sources) ? given.sources : []) {
    const link = typeof one?.link === "string" ? one.link.trim() : "";
    const site = link.length <= 500 ? siteOf(link) : null;
    if (!site || sources.length === 3 || sources.some((source) => source.link === link)) continue;
    sources.push({ title: line(one.title, 150) || site, link, site });
  }
  // Without a page to check it against, nobody can be sure.
  return { sure: given.sure === true && sources.length > 0, steps, papers: lines(given.papers, 6, 120), where: line(given.where, 200), sources };
}
