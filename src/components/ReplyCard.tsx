"use client";

import { useRef, useState } from "react";
import { Button, Card } from "./ui";

export function ReplyCard({
  name,
  text,
  audioBase64,
  toldLabel,
  working,
  onTold,
}: {
  name: string;
  text: string;
  audioBase64: string | null;
  toldLabel: string;
  working: boolean;
  onTold: () => void;
}) {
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
    <Card aria-label={`Reply for ${name}`} className="flex flex-col gap-5">
      <p className="text-3xl leading-snug font-semibold break-words" lang={/\p{Script=Devanagari}/u.test(text) ? "hi" : undefined}>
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
          <Button look="main" className="min-h-16 text-xl" onClick={toggle}>
            <span aria-hidden="true">{playing ? "❚❚" : "▶"}</span>
            {playing ? "Pause" : `Play it to ${name}`}
          </Button>
        </>
      ) : (
        <p role="status" className="rounded-2xl bg-accent-soft px-4 py-3">Read this out to {name}</p>
      )}
      <Button className="w-full" disabled={working} onClick={onTold}>{toldLabel}</Button>
    </Card>
  );
}
