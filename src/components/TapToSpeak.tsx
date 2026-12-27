"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { post, problemText } from "@/lib/api";
import type { AskerText } from "@/lib/askerText";
import { bestFormat } from "@/lib/recording";
import { MicIcon, Spinner } from "./icons";
import { Button } from "./ui";

const MAX_MS = 25_000; // Saaras takes at most 30 seconds
const MIN_MS = 500;
const TAIL_MS = 300; // people tap while they are still saying the last word

const PHASES = ["idle", "opening", "recording", "writing"] as const;
type Phase = (typeof PHASES)[number];

type SpeakWords = Pick<
  AskerText,
  "tapToSpeak" | "micOpening" | "micListening" | "micWriting" | "micOff" | "micTooShort" | "micHeardNothing"
>;

/** The user's own screens are in English. The ask page passes the lines of the chosen language. */
export const ENGLISH: SpeakWords = {
  tapToSpeak: "Tap and speak",
  micOpening: "Wait…",
  micListening: "Listening… tap when done",
  micWriting: "Writing it down…",
  micOff: "The microphone is off or not allowed. You can type instead.",
  micTooShort: "That was too short. Tap, speak, then tap again.",
  micHeardNothing: "Nirvah didn't hear anything. Try again, or type it.",
};

/** One recording. The microphone is on for as long as it is the current one. */
interface Take { stream?: MediaStream; recording?: MediaRecorder; startedAt: number; timer?: ReturnType<typeof setTimeout>; done: boolean }

/** One tap starts, one tap stops. */
export function TapToSpeak({
  disabled,
  words = ENGLISH,
  isName = false,
  onBusy,
  onText,
  onProblem,
}: {
  disabled: boolean;
  words?: SpeakWords;
  /** Only a name is said, and it comes back in Devanagari. */
  isName?: boolean;
  /** True from the first tap until the words are there, so that nothing is sent without them. */
  onBusy: (busy: boolean) => void;
  onText: (text: string) => void;
  onProblem: (problem: string) => void;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const labels: Record<Phase, string> = {
    idle: words.tapToSpeak, opening: words.micOpening, recording: words.micListening, writing: words.micWriting,
  };
  const [seconds, setSeconds] = useState(0);
  const current = useRef<Take | null>(null);

  function go(next: Phase) {
    setPhase(next);
    onBusy(next !== "idle");
  }

  /** Turns the microphone off. Whatever it still sends is thrown away. */
  function drop() {
    clearTimeout(current.current?.timer);
    current.current?.stream?.getTracks().forEach((track) => track.stop());
    current.current = null;
  }

  // Leaving the screen or the app turns the microphone off at once.
  const leave = useEffectEvent(() => {
    const take = current.current;
    if (!take) return;
    if (take.done) {
      // The user had already tapped to finish, so these words are still wanted.
      clearTimeout(take.timer);
      if (take.recording?.state === "recording") take.recording.stop();
      take.stream?.getTracks().forEach((track) => track.stop());
      return;
    }
    drop();
    go("idle");
    if (take.startedAt) onProblem(words.micHeardNothing);
  });
  useEffect(() => {
    const hidden = () => {
      if (document.hidden) leave();
    };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      leave();
    };
  }, []);

  useEffect(() => {
    if (phase !== "recording") return;
    const count = setInterval(() => setSeconds((past) => past + 1), 1000);
    return () => clearInterval(count);
  }, [phase]);

  async function start() {
    const take: Take = { startedAt: 0, done: false };
    current.current = take;
    onProblem("");
    go("opening");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Cancelled while the browser was asking for permission or opening the microphone.
      if (current.current !== take) return stream.getTracks().forEach((track) => track.stop());
      take.stream = stream;

      const mimeType = bestFormat((format) => MediaRecorder.isTypeSupported(format));
      const recording = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      take.recording = recording;
      recording.ondataavailable = (event) => chunks.push(event.data);
      // On an iPhone's home screen the microphone can take a second to open. Words said before this event are lost.
      recording.onstart = () => {
        if (current.current !== take) return;
        take.startedAt = Date.now();
        take.timer = setTimeout(() => recording.stop(), MAX_MS);
        setSeconds(0);
        go("recording");
      };
      // Also when a phone call or the phone itself ends it.
      recording.onstop = () => {
        if (current.current !== take) return;
        drop();
        write(new Blob(chunks, { type: (recording.mimeType || chunks[0]?.type || "").split(";")[0] }));
      };
      recording.start();
    } catch {
      if (current.current !== take) return;
      drop();
      go("idle");
      onProblem(words.micOff);
    }
  }

  function cancel() {
    drop();
    go("idle");
  }

  function stop() {
    const take = current.current;
    if (!take?.recording) return;
    if (Date.now() - take.startedAt < MIN_MS) {
      cancel();
      onProblem(words.micTooShort);
      return;
    }
    clearTimeout(take.timer);
    take.done = true;
    take.timer = setTimeout(() => {
      if (take.recording?.state === "recording") take.recording.stop();
    }, TAIL_MS);
    go("writing");
  }

  async function write(audio: Blob) {
    go("writing");
    try {
      if (!audio.size) return onProblem(words.micHeardNothing);
      const form = new FormData();
      form.append("file", audio, "recap");
      if (isName) form.append("kind", "name");
      const { transcript } = await post<{ transcript: string }>("/api/transcribe", form);
      if (transcript) onText(transcript);
      else onProblem(words.micHeardNothing);
    } catch (error) {
      onProblem(problemText(error));
    } finally {
      go("idle");
    }
  }

  return (
    <Button
      className={`min-h-17 w-full touch-manipulation px-3! py-1.5! ${phase === "recording" ? "border-accent! bg-accent! text-white!" : ""}`}
      disabled={phase === "writing" || (disabled && phase === "idle")}
      aria-live="polite"
      onClick={{ idle: start, opening: cancel, recording: stop, writing: undefined }[phase]}
      // A key that is kept down is one tap, not many.
      onKeyDown={(event) => {
        if (event.repeat) event.preventDefault();
      }}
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
