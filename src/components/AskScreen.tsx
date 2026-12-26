"use client";

import { useState } from "react";
import { post, problemText } from "@/lib/api";
import type { Understood } from "@/lib/types";
import { HoldToSpeak } from "./HoldToSpeak";
import { Button, Problem, fieldStyle, titleStyle } from "./ui";

const MAX_LENGTH = 1000;
const OWN_WISH = /\b(mere liye|mujhe .*chahiye|for me|i want|i need)\b|मेरे लिए|मुझे .*चाहिए/i;

export function AskScreen({
  initialText,
  onUnderstood,
}: {
  initialText: string;
  onUnderstood: (transcript: string, understood: Understood) => void;
}) {
  const [text, setText] = useState(initialText);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState("");
  const [nothing, setNothing] = useState("");

  async function submit() {
    const transcript = text.trim();
    if (!transcript || working) return;
    setWorking(true);
    setProblem("");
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
      <label htmlFor="recap" className={titleStyle}>
        Did someone <em className="whitespace-nowrap text-accent">ask you</em> for something?
      </label>
      <textarea
        id="recap"
        className={`${fieldStyle} min-h-36 resize-none`}
        placeholder="Say who asked, what they need, and by when"
        value={text}
        maxLength={MAX_LENGTH}
        disabled={working}
        onChange={(event) => {
          setText(event.target.value);
          setNothing("");
        }}
      />
      <HoldToSpeak
        disabled={working}
        onProblem={setProblem}
        onText={(spoken) => {
          setNothing("");
          setText((typed) => (typed.trim() ? `${typed.trim()} ${spoken}` : spoken).slice(0, MAX_LENGTH));
        }}
      />
      {problem && <Problem>{problem}</Problem>}
      {nothing && (
        <p role="status" className="rounded-box bg-good-soft px-4 py-3 text-good">
          {nothing}
        </p>
      )}
      <Button type="submit" look="main" disabled={working || !text.trim()}>
        {working ? "Working it out…" : "Continue"}
      </Button>
    </form>
  );
}
