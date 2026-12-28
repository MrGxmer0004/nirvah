"use client";

import { useEffect, useRef, useState } from "react";
import { useText } from "@/lib/language";
import { CalendarButton } from "./CalendarButton";
import { TimePicker } from "./TimePicker";
import type { Suggestion } from "./SuggestedTime";
import { ArrowRightIcon, Spinner } from "./icons";
import { Button, Card, Problem, fieldStyle, quoteStyle } from "./ui";

const questionStyle = "scroll-mt-6 font-serif text-[1.75rem] leading-tight outline-none!";

/** Brings a new question into view, without opening the keyboard over it. */
function Question({ id, children }: { id: string; children: React.ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "center" });
  }, []);
  return <h2 ref={heading} id={id} tabIndex={-1} className={questionStyle}>{children}</h2>;
}

/** One missing detail. It is a form of its own, so Enter answers the question. */
function Answer({ question, max, working, children, onAnswer }: {
  question: string;
  max: number;
  working: boolean;
  children?: React.ReactNode;
  onAnswer: (answer: string) => void;
}) {
  const { t } = useText();
  const [answer, setAnswer] = useState("");
  return (
    <Card>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (answer.trim() && !working) onAnswer(answer.trim());
        }}
      >
        <Question id="question">{question}</Question>
        <input
          aria-labelledby="question"
          className={fieldStyle}
          value={answer}
          maxLength={max}
          disabled={working}
          onChange={(event) => setAnswer(event.target.value)}
        />
        <Button type="submit" look="main" disabled={working || !answer.trim()}>
          {working ? <><Spinner />{t("workingOut")}</> : <>{t("goOn")}<ArrowRightIcon /></>}
        </Button>
        {children}
      </form>
    </Card>
  );
}

export function WhoAsked({ mentioned, working, onAnswer, onNobody }: {
  mentioned: string[];
  working: boolean;
  onAnswer: (name: string) => void;
  onNobody: () => void;
}) {
  const { t } = useText();
  return (
    <Answer question={t("whoAskedThis")} max={40} working={working} onAnswer={onAnswer}>
      {mentioned.map((name) => (
        <Button key={name} className="wrap-anywhere" disabled={working} onClick={() => onAnswer(name)}>{t("askedMeSelf", { name })}</Button>
      ))}
      <Button disabled={working} onClick={onNobody}>{t("nobodyAsked")}</Button>
    </Answer>
  );
}

export function WhatToDo({ working, onAnswer }: { working: boolean; onAnswer: (task: string) => void }) {
  const { t } = useText();
  return <Answer question={t("whatNeeded")} max={200} working={working} onAnswer={onAnswer} />;
}

/** Nirvah keeps no task for the user's own idea, but their calendar can. */
export function OwnIdea({ summary, suggestion, onAsked }: { summary: string; suggestion: Suggestion; onAsked: () => void }) {
  const { t, reason, time } = useText();
  const [at, setAt] = useState(suggestion.at);
  const [picking, setPicking] = useState(!suggestion.at);
  return (
    <Card className="flex flex-col gap-4">
      <Question id="own">{t("ownIdea")}</Question>
      <p>{t("ownCalendar")}</p>
      {!suggestion.at && picking && <Problem>{reason(suggestion.reason)}</Problem>}
      {picking ? (
        <TimePicker
          label={t("whenQuestion")}
          start={at}
          now={suggestion.now}
          onPick={(picked) => {
            setAt(picked);
            setPicking(false);
          }}
          onCancel={at ? () => setPicking(false) : undefined}
        />
      ) : at && (
        <>
          <div>
            <p className={quoteStyle}>{summary}</p>
            <p className="text-soft">{time(at)}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Button className="px-3!" onClick={() => setPicking(true)}>{t("changeTime")}</Button>
            <CalendarButton key={at} name="" summary={summary} promisedAt={at} />
          </div>
        </>
      )}
      <Button look="quiet" onClick={onAsked}>{t("someoneAsked")}</Button>
    </Card>
  );
}
