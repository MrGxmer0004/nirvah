"use client";

import { useState } from "react";
import { post, problemText } from "@/lib/api";
import { dayAndTime, shortDayAndTime } from "@/lib/indiaTime";
import { readOwner } from "@/lib/ownerStore";
import type { OwnerAsk } from "@/lib/store";
import { addAskTask, changeTask, openTask } from "@/lib/taskStore";
import { addUnderstanding } from "@/lib/tasks";
import type { Understood } from "@/lib/types";
import { answerAsk } from "@/lib/useAsks";
import { CannotForm } from "./CannotForm";
import { ClockIcon, MessageIcon, Spinner, TickIcon } from "./icons";
import { TimePicker } from "./TimePicker";
import { Button, Card, Problem, Tile, quoteStyle } from "./ui";

const RELATIONS = { parent: "Parent", family: "Family", friend: "Friend", other: "" };

/** An ask nobody has answered yet. It becomes a task only when the user says yes. */
export function NewAskCard({ ask, now, onAnswered }: { ask: OwnerAsk; now: number; onAnswered: (ask: OwnerAsk) => void }) {
  const [mode, setMode] = useState<"answer" | "time" | "cannot">("answer");
  const [working, setWorking] = useState("");
  const [problem, setProblem] = useState("");
  const { suggestedAt } = ask;
  const [passed, setPassed] = useState(suggestedAt !== null && new Date(suggestedAt).getTime() <= now);

  async function sayYes(newTime: string | null) {
    // The card may have been open since before the suggested time.
    if (!newTime && suggestedAt && new Date(suggestedAt).getTime() <= Date.now()) {
      setPassed(true);
      return;
    }
    setWorking("Saying yes…");
    setProblem("");
    let accepted: OwnerAsk;
    try {
      accepted = await answerAsk(ask.id, newTime ? { action: "change_time", promisedAt: newTime } : { action: "accept" });
    } catch (error) {
      setProblem(problemText(error));
      setWorking("");
      return;
    }
    const task = addAskTask(accepted);
    setWorking("Working out who can help…");
    try {
      const understood = await post<Understood>("/api/understand", { transcript: ask.text, from: ask.from }, readOwner()?.ownerKey);
      changeTask(task.id, (current) => addUnderstanding(current, understood));
    } catch (error) {
      // The promise stands, and the task keeps the asker's own words.
      console.error(error);
    }
    onAnswered(accepted);
    openTask(task.id);
  }

  async function sayNo(replyText: string | null) {
    setWorking("Telling them…");
    setProblem("");
    try {
      onAnswered(await answerAsk(ask.id, { action: "decline", replyText }));
    } catch (error) {
      setProblem(problemText(error));
      setWorking("");
    }
  }

  return (
    <Card aria-label={`Ask from ${ask.from.name}`} className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Tile><MessageIcon /></Tile>
        <div className="min-w-0">
          <h3 className="text-xl leading-snug font-medium break-words">{ask.from.name}</h3>
          {RELATIONS[ask.from.relation] && <p className="leading-snug text-soft">{RELATIONS[ask.from.relation]}</p>}
        </div>
      </div>
      <p className={`${quoteStyle} whitespace-pre-wrap`}>{ask.text.trim()}</p>
      <p className="flex gap-2 text-soft [&>svg]:mt-0.5"><ClockIcon />{suggestedAt ? `By ${dayAndTime(suggestedAt)}` : "No hurry"}</p>
      {passed && <p className="rounded-box bg-warn-soft px-4 py-3 text-warn">That time has passed. Pick a new one.</p>}
      {problem && <Problem>{problem}</Problem>}

      {working && mode === "answer" && <p role="status" className="flex items-center gap-2 font-medium"><Spinner />{working}</p>}

      {!working && mode === "answer" && (
        <div className="flex flex-col gap-3">
          {suggestedAt && !passed && (
            <Button look="main" className="px-3! max-[380px]:px-1! max-[380px]:[&>svg]:hidden" onClick={() => sayYes(null)}><TickIcon />Yes, by {shortDayAndTime(suggestedAt)}</Button>
          )}
          <div className="grid grid-cols-[auto_1fr] gap-3">
            <Button className="px-3!" onClick={() => setMode("cannot")}>I can&apos;t</Button>
            <Button look={suggestedAt && !passed ? "second" : "main"} className="px-3!" onClick={() => setMode("time")}>
              {suggestedAt && !passed ? "Change the time" : "Yes, pick a time"}
            </Button>
          </div>
        </div>
      )}

      {mode === "time" && (
        <>
          <TimePicker
            label="When will you do it?"
            start={suggestedAt}
            now={now}
            working={working !== ""}
            onPick={sayYes}
            onCancel={() => setMode("answer")}
          />
          {working && <p role="status" className="flex items-center gap-2 font-medium"><Spinner />{working}</p>}
        </>
      )}

      {mode === "cannot" && (
        <CannotForm name={ask.from.name} working={working !== ""} onTell={sayNo} onBack={() => setMode("answer")} />
      )}
    </Card>
  );
}
