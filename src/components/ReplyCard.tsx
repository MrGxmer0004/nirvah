"use client";

import { useState } from "react";
import { useText } from "@/lib/language";
import { NameFix } from "./NameFix";
import { PlayButton } from "./PlayButton";
import { Button, Card, quoteStyle } from "./ui";

/** The reply to read and hear before it goes out. */
export function ReplyCard({ name, text, audioBase64, people, working, onNameSaved }: {
  name: string;
  text: string;
  audioBase64: string | null;
  /** Whose names the voice says. */
  people: string[];
  working: boolean;
  onNameSaved: () => void;
}) {
  const { t } = useText();
  const [fixing, setFixing] = useState(false);
  // The words still work when this browser can't play the audio.
  const [broken, setBroken] = useState(false);

  return (
    <Card aria-label={t("replyFor", { name })} className="flex flex-col gap-5">
      <p className={quoteStyle} lang={/\p{Script=Devanagari}/u.test(text) ? "hi" : undefined}>
        {text}
      </p>
      {audioBase64 && !broken ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <PlayButton audioBase64={audioBase64} onBroken={() => setBroken(true)} />
            <Button className="px-3!" aria-expanded={fixing} disabled={working} onClick={() => setFixing(!fixing)}>{t("nameWrong")}</Button>
          </div>
          {fixing && <NameFix people={people} working={working} onSaved={onNameSaved} onCancel={() => setFixing(false)} />}
        </>
      ) : (
        <p role="status" className="rounded-box bg-accent-soft px-4 py-3">{t("readOut", { name })}</p>
      )}
    </Card>
  );
}
