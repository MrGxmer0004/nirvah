"use client";

import { useRef, useState } from "react";
import { useText } from "@/lib/language";
import { NameFix } from "./NameFix";
import { PauseIcon, PlayIcon } from "./icons";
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
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  // The words still work when this browser can't play the audio.
  const [broken, setBroken] = useState(false);

  function toggle() {
    if (!audio.current) return;
    if (playing) audio.current.pause();
    else audio.current.play().catch(() => setPlaying(false)); // a file that can't play reaches onError
  }

  return (
    <Card aria-label={t("replyFor", { name })} className="flex flex-col gap-5">
      <p className={quoteStyle} lang={/\p{Script=Devanagari}/u.test(text) ? "hi" : undefined}>
        {text}
      </p>
      {audioBase64 && !broken ? (
        <>
          <audio
            ref={audio}
            src={`data:audio/mpeg;base64,${audioBase64}`}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onError={() => setBroken(true)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Button className="px-3!" onClick={toggle}>
              {playing ? <PauseIcon /> : <PlayIcon />}
              {t(playing ? "pause" : "listenFirst")}
            </Button>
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
