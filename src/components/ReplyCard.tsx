"use client";

import { useRef, useState } from "react";
import { Button, Card } from "./ui";

export function ReplyCard({
  name,
  text,
  audioBase64,
  onTold,
}: {
  name: string;
  text: string;
  audioBase64: string | null;
  onTold: () => void;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);

  function toggle() {
    if (!audio.current) return;
    if (playing) audio.current.pause();
    else audio.current.play().catch(() => setPlaying(false));
  }

  return (
    <Card className="flex flex-col gap-5">
      <p className="text-2xl leading-snug font-semibold" lang="hi-Latn">{text}</p>
      {audioBase64 ? (
        <>
          <audio
            ref={audio}
            src={`data:audio/mpeg;base64,${audioBase64}`}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
          />
          <Button look="main" className="min-h-16 text-xl" onClick={toggle}>
            <span aria-hidden="true">{playing ? "❚❚" : "▶"}</span>
            {playing ? "Pause" : `Play it to ${name}`}
          </Button>
        </>
      ) : (
        <p className="rounded-2xl bg-accent-soft px-4 py-3">Read this out to {name}</p>
      )}
      <Button className="w-full" onClick={onTold}>Told them</Button>
    </Card>
  );
}
