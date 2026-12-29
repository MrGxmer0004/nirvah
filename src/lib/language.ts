"use client";

import { useSyncExternalStore } from "react";
import { problemText } from "./api";
import { askerText, dayAndTimeIn, fill, HTML_LANG } from "./askerText";
import { LANGUAGE_NAMES, type AskLanguage } from "./asks";
import { useStored, writeStored } from "./browserStore";
import { dayAndTime, indiaDay, shortDayAndTime } from "./indiaTime";
import { EN, type AppLines, type LineKey } from "./words/en";

// The language of the screens: the one picked in the menu, or else the one the phone is set to.
// It comes from the browser's own language list. Nirvah never looks at where someone is.
const KEY = "nirvah.language.v1";
const isOurs = (code: string | null): code is AskLanguage => code !== null && Object.hasOwn(LANGUAGE_NAMES, code);

/** The first language on the phone's list that Nirvah has. "hi-Latn" is Hindi in English letters, which we don't have. */
export function firstOurs(wanted: readonly string[]): AskLanguage {
  for (const tag of wanted) {
    const [code, ...rest] = tag.toLowerCase().split("-");
    const ours = `${code === "or" ? "od" : code}-IN`;
    if (!rest.includes("latn") && isOurs(ours)) return ours;
  }
  return "en-IN";
}

function onPhoneChange(changed: () => void) {
  window.addEventListener("languagechange", changed);
  return () => window.removeEventListener("languagechange", changed);
}

export function useLanguage(): AskLanguage {
  const picked = useStored("local", KEY);
  const phone = useSyncExternalStore(onPhoneChange, () => firstOurs(navigator.languages ?? [navigator.language]), () => "en-IN" as const);
  return isOurs(picked) ? picked : phone;
}

export const pickLanguage = (language: AskLanguage) => writeStored("local", KEY, language);

// ---- The lines. English is always there. Another language is fetched when it is needed, because each is about 40 KB. ----

const LOAD: Record<Exclude<AskLanguage, "en-IN">, () => Promise<{ lines: AppLines }>> = {
  "hi-IN": () => import("./words/hi"),
  "bn-IN": () => import("./words/bn"),
  "gu-IN": () => import("./words/gu"),
  "kn-IN": () => import("./words/kn"),
  "ml-IN": () => import("./words/ml"),
  "mr-IN": () => import("./words/mr"),
  "od-IN": () => import("./words/od"),
  "pa-IN": () => import("./words/pa"),
  "ta-IN": () => import("./words/ta"),
  "te-IN": () => import("./words/te"),
};

const loaded = new Map<AskLanguage, AppLines>([["en-IN", EN]]);
const loading = new Set<AskLanguage>();
const waiting = new Set<() => void>();

function load(language: AskLanguage) {
  if (language === "en-IN" || loaded.has(language) || loading.has(language)) return;
  loading.add(language);
  LOAD[language]()
    .then(({ lines }) => loaded.set(language, lines))
    // Without a connection the screens stay in English, and the next visit tries again.
    .catch(() => {})
    .finally(() => {
      loading.delete(language);
      waiting.forEach((changed) => changed());
    });
}

const KEY_OF = new Map(Object.entries(EN).map(([key, line]) => [line, key as LineKey]));

/** Everything a screen says, in one language. */
export function textIn(language: AskLanguage, lines: AppLines) {
  const english = language === "en-IN";

  /** A line, with its {name} and the like filled in. */
  const t = (key: LineKey, values: Record<string, string | number> = {}) => fill(lines[key], values);

  /** A sentence that reaches the screen in English, such as one from our server. Null when we have no other words for it. */
  const known = (sentence: string): string | null => {
    const key = KEY_OF.get(sentence);
    return key ? lines[key] : english ? sentence : null;
  };

  const timed = (key: "dayTime" | "byTime" | "yesByTime", iso: string, short = false) => {
    const written = short ? shortDayAndTime(iso) : dayAndTime(iso);
    // Short names of days are only used in English.
    const parts = english ? null : dayAndTimeIn(language, dayAndTime(iso));
    const [day, time] = written.split(", ");
    return t(key, parts ?? { day, time });
  };

  return {
    t,
    language,
    lang: HTML_LANG[language],
    asker: askerText(language),
    /** A problem in one sentence. What only exists in English is left out in other languages. */
    known: (sentence: string) => known(sentence) ?? (sentence && lines.failed),
    /** Why a time was suggested. The model writes its reasons in English, so other languages get our own line. */
    reason: (sentence: string) => known(sentence) ?? (sentence && lines.reasonFits),
    /** Any error, with what to do next. */
    problem(error: unknown): string {
      if (english) return problemText(error);
      const detail = error instanceof Error && error.message ? known(error.message) : null;
      return detail ? `${lines.failed} ${detail}` : lines.failed;
    },
    time: (iso: string) => timed("dayTime", iso),
    /** Only "6 PM" when that is today, or else the day too. */
    soonTime(iso: string, now: number): string {
      if (indiaDay(Date.parse(iso)) !== indiaDay(now)) return timed("dayTime", iso, true);
      const written = dayAndTime(iso);
      return (english ? null : dayAndTimeIn(language, written)?.time) ?? written.split(", ")[1];
    },
    byTime: (iso: string, short = false) => timed("byTime", iso, short),
    yesByTime: (iso: string) => timed("yesByTime", iso, true),
    /** "Mummy and Rohan are waiting on you", with each person named once. */
    waitingFor(names: string[]): string {
      const people = [...new Map(names.map((name) => [name.trim().toLowerCase(), name.trim()])).values()];
      if (people.length === 0) return "";
      if (people.length === 1) return t("waitingOne", { names: people[0] });
      const all = people.length > 3
        ? t("moreNames", { names: people.slice(0, 2).join(", "), count: people.length - 2 })
        : t("twoNames", { names: people.slice(0, -1).join(", "), last: people.at(-1)! });
      return t("waitingMany", { names: all });
    },
  };
}

export type AppText = ReturnType<typeof textIn>;

const made = new Map<AskLanguage, AppText>();

/** The words for this screen, in the user's language or in the one that is given. English until the others have arrived. */
export function useText(given?: AskLanguage): AppText {
  const own = useLanguage();
  const language = given ?? own;
  const ready = useSyncExternalStore(
    (changed) => {
      waiting.add(changed);
      load(language);
      return () => waiting.delete(changed);
    },
    () => loaded.has(language),
    () => language === "en-IN",
  );
  const shown = ready ? language : "en-IN";
  if (!made.has(shown)) made.set(shown, textIn(shown, loaded.get(shown)!));
  return made.get(shown)!;
}
