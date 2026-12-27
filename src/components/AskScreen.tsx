"use client";

import { useEffect, useRef, useState } from "react";
import { post, problemText } from "@/lib/api";
import { shrinkPhoto } from "@/lib/shrinkPhoto";
import type { Understood } from "@/lib/types";
import { HoldToSpeak } from "./HoldToSpeak";
import { ArrowRightIcon, CameraIcon, Spinner } from "./icons";
import { Button, Problem, fieldStyle, titleStyle } from "./ui";

const MAX_LENGTH = 1000;
const MAX_NAME = 40;
const MAX_PHOTO_LENGTH = 900; // leaves room for who asked
const OWN_WISH = /\b(mere liye|mujhe .*chahiye|for me|i want|i need)\b|मेरे लिए|मुझे .*चाहिए/i;

export function AskScreen({
  big,
  text,
  onText: setText,
  onUnderstood,
}: {
  /** The first thing on the page, or a box opened further down it. */
  big: boolean;
  text: string;
  onText: (change: (current: string) => string) => void;
  onUnderstood: (transcript: string, understood: Understood) => void;
}) {
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState("");
  const [inputProblem, setInputProblem] = useState(""); // from the microphone or the photo
  const [reading, setReading] = useState(false);
  // Set once a photo has been read. It shows what was asked, but not who asked.
  const [fromPhoto, setFromPhoto] = useState<{ cut: boolean } | null>(null);
  const [askedBy, setAskedBy] = useState("");
  const photo = useRef<HTMLInputElement>(null);
  const busy = working || reading;
  const ready = text.trim() !== "" && (!fromPhoto || askedBy.trim() !== "");
  const [nothing, setNothing] = useState("");

  const Heading = big ? "h1" : "h2";
  const heading = useRef<HTMLHeadingElement>(null);
  const openedLater = useRef(!big);
  useEffect(() => {
    if (!openedLater.current) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView();
  }, []);

  async function submit() {
    if (!ready || busy) return;
    const transcript = fromPhoto ? `${askedBy.trim()} asked me: ${text.trim()}` : text.trim();
    setWorking(true);
    setProblem("");
    setInputProblem("");
    setNothing("");
    try {
      const understood = await post<Understood>("/api/understand", { transcript });
      if (understood.hasRequest) onUnderstood(transcript, understood);
      else {
        setNothing(
          OWN_WISH.test(transcript)
            ? "Nirvah only handles what someone else asked you to do."
            : "Nothing to do. Enjoy your evening.",
        );
      }
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setWorking(false);
    }
  }

  async function read(chosen: File) {
    setReading(true);
    setInputProblem("");
    setProblem("");
    setNothing("");
    try {
      const form = new FormData();
      form.append("file", await shrinkPhoto(chosen));
      const { text: found } = await post<{ text: string }>("/api/read-photo", form);
      const all = text.trim() ? `${text.trim()}\n${found}` : found;
      setText(() => all.slice(0, MAX_PHOTO_LENGTH));
      setFromPhoto({ cut: all.length > MAX_PHOTO_LENGTH });
    } catch (error) {
      // These say what to do next, so they need no "Try again" in front.
      setInputProblem((error instanceof Error && error.message) || problemText(error));
    } finally {
      setReading(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex flex-col gap-2">
        <Heading ref={heading} tabIndex={-1} className={`scroll-mt-6 outline-none! ${big ? titleStyle : "font-serif text-[1.75rem] leading-tight"}`}>
          <label htmlFor="recap">
            Did someone <em className="whitespace-nowrap text-accent">ask you</em> for something?
          </label>
        </Heading>
        <p className="text-soft">Tell Nirvah once. It helps you get it done and reply to them.</p>
      </div>
      <textarea
        id="recap"
        className={`${fieldStyle} resize-none ${fromPhoto ? "field-sizing-content max-h-96 min-h-56" : "min-h-32"}`}
        placeholder="Say who asked, what they need, and by when"
        value={text}
        maxLength={fromPhoto ? MAX_PHOTO_LENGTH : MAX_LENGTH}
        disabled={busy}
        onChange={(event) => {
          const typed = event.target.value;
          setText(() => typed);
          setNothing("");
        }}
      />
      {fromPhoto && (
        <p role="status" className="text-soft">
          {fromPhoto.cut ? "The photo had more words than fit here. Keep only what they asked for." : "This is what the photo says. Fix anything that is wrong."}
        </p>
      )}
      <HoldToSpeak
        disabled={busy}
        onProblem={setInputProblem}
        onText={(spoken) => {
          setNothing("");
          setText((typed) => (typed.trim() ? `${typed.trim()} ${spoken}` : spoken).slice(0, fromPhoto ? MAX_PHOTO_LENGTH : MAX_LENGTH));
        }}
      />
      <input
        ref={photo}
        type="file"
        accept="image/jpeg,image/png"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          event.target.value = ""; // so the same photo can be picked again
          if (chosen) read(chosen);
        }}
      />
      <Button className="w-full" disabled={busy} aria-live="polite" onClick={() => photo.current?.click()}>
        {reading ? <><Spinner />Reading your photo…</> : <><CameraIcon />{fromPhoto ? "Add another photo" : "Add a photo"}</>}
      </Button>
      {reading && <p className="text-center text-soft">This can take half a minute.</p>}
      <p className="text-soft">
        Sarvam reads this photo and may keep it for 45 days. Don&apos;t add IDs, bank papers or prescriptions.
      </p>
      {inputProblem && (
        <div className="flex flex-col gap-3">
          <Problem>{inputProblem}</Problem>
          <Button onClick={() => document.getElementById("recap")?.focus()}>Type it instead</Button>
        </div>
      )}
      {problem && <Problem>{problem}</Problem>}
      {nothing && (
        <p role="status" className="rounded-box bg-good-soft px-4 py-3 text-good">
          {nothing}
        </p>
      )}
      {fromPhoto && (
        <label className="fade-in flex flex-col gap-2">
          <span className="font-serif text-[1.75rem] leading-tight">Who asked you?</span>
          <input
            className={fieldStyle}
            placeholder="Mummy, Rohan, Class teacher"
            value={askedBy}
            maxLength={MAX_NAME}
            disabled={busy}
            onChange={(event) => setAskedBy(event.target.value)}
          />
        </label>
      )}
      <Button type="submit" look="main" disabled={busy || !ready}>
        {working ? <><Spinner />Working it out…</> : <>Continue<ArrowRightIcon /></>}
      </Button>
    </form>
  );
}
