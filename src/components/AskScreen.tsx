"use client";

import { useEffect, useRef, useState } from "react";
import { post, problemText } from "@/lib/api";
import type { Understood } from "@/lib/types";
import { HoldToSpeak } from "./HoldToSpeak";
import { ArrowRightIcon, Spinner } from "./icons";
import { Button, Problem, fieldStyle, titleStyle } from "./ui";

const MAX_LENGTH = 1000;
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
  const [micProblem, setMicProblem] = useState("");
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
    const transcript = text.trim();
    if (!transcript || working) return;
    setWorking(true);
    setProblem("");
    setMicProblem("");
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
        className={`${fieldStyle} min-h-32 resize-none`}
        placeholder="Say who asked, what they need, and by when"
        value={text}
        maxLength={MAX_LENGTH}
        disabled={working}
        onChange={(event) => {
          const typed = event.target.value;
          setText(() => typed);
          setNothing("");
        }}
      />
      <HoldToSpeak
        disabled={working}
        onProblem={setMicProblem}
        onText={(spoken) => {
          setNothing("");
          setText((typed) => (typed.trim() ? `${typed.trim()} ${spoken}` : spoken).slice(0, MAX_LENGTH));
        }}
      />
      {micProblem && (
        <div className="flex flex-col gap-3">
          <Problem>{micProblem}</Problem>
          <Button onClick={() => document.getElementById("recap")?.focus()}>Type it instead</Button>
        </div>
      )}
      {problem && <Problem>{problem}</Problem>}
      {nothing && (
        <p role="status" className="rounded-box bg-good-soft px-4 py-3 text-good">
          {nothing}
        </p>
      )}
      <Button type="submit" look="main" disabled={working || !text.trim()}>
        {working ? <><Spinner />Working it out…</> : <>Continue<ArrowRightIcon /></>}
      </Button>
    </form>
  );
}
