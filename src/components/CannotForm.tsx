"use client";

import { useState } from "react";
import { useText } from "@/lib/language";
import { Button, fieldStyle } from "./ui";

const MAX_WORDS = 300;

/** "I can't", with the user's own words for the asker, if they want to add any. */
export function CannotForm({
  name,
  working,
  onTell,
  onBack,
}: {
  name: string;
  working: boolean;
  onTell: (words: string | null) => void;
  onBack: () => void;
}) {
  const { t } = useText();
  const [words, setWords] = useState("");
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onTell(words.trim() || null);
      }}
    >
      <label className="flex flex-col gap-1">
        <span className="font-medium">{t("sayWhy", { name })}</span>
        <textarea
          className={`${fieldStyle} min-h-24 resize-none`}
          value={words}
          maxLength={MAX_WORDS}
          disabled={working}
          onChange={(event) => setWords(event.target.value)}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <Button disabled={working} onClick={onBack}>{t("back")}</Button>
        <Button type="submit" look="main" disabled={working}>{t(working ? "tellingThem" : "tellThem")}</Button>
      </div>
    </form>
  );
}
