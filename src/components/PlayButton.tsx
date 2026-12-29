"use client";

import { useRef, useState } from "react";
import { useText } from "@/lib/language";
import { PauseIcon, PlayIcon } from "./icons";
import { Button } from "./ui";

/** Plays a base64 MP3. onBroken: this browser can't play it. */
export function PlayButton({ audioBase64, onBroken }: { audioBase64: string; onBroken: () => void }) {
  const { t } = useText();
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);

  function toggle() {
    if (!audio.current) return;
    if (playing) audio.current.pause();
    else audio.current.play().catch(() => setPlaying(false)); // a file that can't play reaches onError
  }

  return (
    <>
      <audio
        ref={audio}
        src={`data:audio/mpeg;base64,${audioBase64}`}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={onBroken}
      />
      <Button className="px-3!" onClick={toggle}>
        {playing ? <PauseIcon /> : <PlayIcon />}
        {t(playing ? "pause" : "listenFirst")}
      </Button>
    </>
  );
}
