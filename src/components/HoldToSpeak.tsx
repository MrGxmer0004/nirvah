"use client";

import { useEffect, useRef, useState } from "react";
import { post, problemText } from "@/lib/api";
import type { AskerText } from "@/lib/askerText";
import { MicIcon, Spinner } from "./icons";
import { Button } from "./ui";

const MAX_MS = 25_000; // Saaras takes at most 30 seconds
const MIN_MS = 500;
const FORMATS = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

const PHASES = ["idle", "opening", "recording", "writing"] as const;
type Phase = (typeof PHASES)[number];

type SpeakWords = Pick<
  AskerText,
  "holdToSpeak" | "micOpening" | "micListening" | "micWriting" | "micOff" | "micReady" | "micTooShort" | "micHeardNothing"
>;

/** The user's own screens are in English. The ask page passes the lines of the chosen language. */
export const ENGLISH: SpeakWords = {
  holdToSpeak: "Hold and speak",
  micOpening: "Opening the microphone…",
  micListening: "Listening… let go when done",
  micWriting: "Writing it down…",
  micOff: "The microphone is off or not allowed. You can type instead.",
  micReady: "The microphone is ready. Hold the button while you speak.",
  micTooShort: "That was too short. Hold the button while you speak.",
  micHeardNothing: "Nirvah didn't hear anything. Try again, or type it.",
};

export function HoldToSpeak({
  disabled,
  words = ENGLISH,
  isName = false,
  onText,
  onProblem,
}: {
  disabled: boolean;
  words?: SpeakWords;
  /** Only a name is said, and it comes back in Devanagari. */
  isName?: boolean;
  onText: (text: string) => void;
  onProblem: (problem: string) => void;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const labels: Record<Phase, string> = {
    idle: words.holdToSpeak, opening: words.micOpening, recording: words.micListening, writing: words.micWriting,
  };
  const [seconds, setSeconds] = useState(0);
  const holding = useRef(false);
  const recorder = useRef<MediaRecorder | null>(null);

  // Leaving the screen turns the microphone off.
  useEffect(() => () => {
    holding.current = false;
    if (recorder.current?.state === "recording") {
      recorder.current.onstop = null;
      recorder.current.stop();
    }
    recorder.current?.stream.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    if (phase !== "recording") return;
    const count = setInterval(() => setSeconds((current) => current + 1), 1000);
    return () => clearInterval(count);
  }, [phase]);

  async function start() {
    if (disabled || phase !== "idle") return;
    holding.current = true;
    onProblem("");
    setPhase("opening");

    let stream: MediaStream;
    try {
      if (!navigator.mediaDevices || typeof MediaRecorder === "undefined") throw new Error("unsupported");
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setPhase("idle");
      onProblem(words.micOff);
      return;
    }
    const close = () => stream.getTracks().forEach((track) => track.stop());

    // The first press often ends while the browser asks for permission.
    if (!holding.current) {
      close();
      setPhase("idle");
      onProblem(words.micReady);
      return;
    }

    const mimeType = FORMATS.find((format) => MediaRecorder.isTypeSupported(format));
    const recording = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    const startedAt = Date.now();
    const limit = setTimeout(stop, MAX_MS);
    recorder.current = recording;
    recording.ondataavailable = (event) => chunks.push(event.data);
    recording.onstop = () => {
      clearTimeout(limit);
      close();
      if (Date.now() - startedAt < MIN_MS) {
        setPhase("idle");
        onProblem(words.micTooShort);
        return;
      }
      write(new Blob(chunks, { type: (recording.mimeType || "audio/webm").split(";")[0] }));
    };
    recording.start();
    setSeconds(0);
    setPhase("recording");
  }

  function stop() {
    holding.current = false;
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  async function write(audio: Blob) {
    setPhase("writing");
    try {
      const form = new FormData();
      form.append("file", audio, `recap.${audio.type.split("/")[1] ?? "webm"}`);
      if (isName) form.append("kind", "name");
      const { transcript } = await post<{ transcript: string }>("/api/transcribe", form);
      if (transcript) onText(transcript);
      else onProblem(words.micHeardNothing);
    } catch (error) {
      onProblem(problemText(error));
    } finally {
      setPhase("idle");
    }
  }

  return (
    <Button
      className={`min-h-17 w-full touch-none px-3! py-1.5! active:scale-100! ${phase === "recording" ? "border-accent! bg-accent! text-white!" : ""}`}
      disabled={disabled || phase === "writing"}
      aria-live="polite"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        start();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if ((event.key === " " || event.key === "Enter") && !event.repeat) {
          event.preventDefault();
          start();
        }
      }}
      onKeyUp={(event) => {
        if (event.key === " " || event.key === "Enter") stop();
      }}
      onBlur={stop}
    >
      {/* Every line keeps its place, so the button is always as tall as the longest one, in any language. */}
      <span className="grid w-full">
        {PHASES.map((each) => (
          <span key={each} className={`col-start-1 row-start-1 flex items-center justify-center gap-2.5 ${each === phase ? "" : "invisible"}`}>
            {each === "idle" && <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-white"><MicIcon /></span>}
            {each === "recording" && <span aria-hidden="true" className="size-3 shrink-0 animate-pulse rounded-full bg-white" />}
            {(each === "opening" || each === "writing") && <Spinner />}
            <span>{labels[each]}</span>
            {each === "recording" && <span aria-hidden="true" className="whitespace-nowrap tabular-nums">0:{String(seconds).padStart(2, "0")}</span>}
          </span>
        ))}
      </span>
    </Button>
  );
}
