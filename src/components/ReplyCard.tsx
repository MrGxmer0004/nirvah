"use client";

import { useRef, useState } from "react";
import { PauseIcon, PlayIcon } from "./icons";
import { Button, Card, quoteStyle } from "./ui";

/** The reply to read and hear before it goes out. */
export function ReplyCard({ name, text, audioBase64 }: { name: string; text: string; audioBase64: string | null }) {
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
          <Button onClick={toggle}>
            {playing ? <PauseIcon /> : <PlayIcon />}
            {playing ? "Pause" : "Listen first"}
          </Button>
        </>
      ) : (
        <p role="status" className="rounded-box bg-accent-soft px-4 py-3">Read this out to {name}</p>
      )}
    </Card>
  );
}
