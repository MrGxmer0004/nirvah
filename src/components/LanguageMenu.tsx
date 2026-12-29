"use client";

import { LANGUAGE_NAMES, type AskLanguage } from "@/lib/asks";
import { pickLanguage, useLanguage, useText } from "@/lib/language";
import { GlobeIcon } from "./icons";
import { fieldStyle } from "./ui";

/** Every language under its own name, so that someone who can't read the page still finds theirs. */
export function LanguageMenu() {
  const language = useLanguage();
  const { t } = useText();
  return (
    <label className="flex min-w-0 items-center gap-2 text-soft">
      <GlobeIcon />
      <span className="sr-only">{t("language")}</span>
      <select
        className={`${fieldStyle} min-h-12 w-auto! min-w-0 pl-3! py-2!`}
        value={language}
        onChange={(event) => pickLanguage(event.target.value as AskLanguage)}
      >
        {Object.entries(LANGUAGE_NAMES).map(([code, name]) => <option key={code} value={code} lang={code}>{name}</option>)}
      </select>
    </label>
  );
}
