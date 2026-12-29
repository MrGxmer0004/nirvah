"use client";

import { useState } from "react";
import { post } from "@/lib/api";
import { useText } from "@/lib/language";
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

const RELATIONS = { parent: "parent", family: "family", friend: "friend", other: null } as const;

/** An ask nobody has answered yet. It becomes a task only when the user says yes. */
export function NewAskCard({ ask, otherPhone, now, onAnswered }: { ask: OwnerAsk; otherPhone: boolean; now: number; onAnswered: (ask: OwnerAsk) => void }) {
  const { t, byTime, yesByTime, problem: problemText } = useText();
  const [mode, setMode] = useState<"answer" | "time" | "cannot">("answer");
  const [working, setWorking] = useState("");
  const [problem, setProblem] = useState("");
  const { suggestedAt } = ask;
  const relation = RELATIONS[ask.from.relation];
  const [passed, setPassed] = useState(suggestedAt !== null && new Date(suggestedAt).getTime() <= now);

  async function sayYes(newTime: string | null) {
    // The card may have been open since before the suggested time.
    if (!newTime && suggestedAt && new Date(suggestedAt).getTime() <= Date.now()) {
      setPassed(true);
      return;
    }
    setWorking(t("sayingYes"));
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
    setWorking(t("workingWho"));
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
    setWorking(t("tellingThem"));
    setProblem("");
    try {
      onAnswered(await answerAsk(ask.id, { action: "decline", replyText }));
    } catch (error) {
      setProblem(problemText(error));
      setWorking("");
    }
  }

  return (
    <Card aria-label={t("askFrom", { name: ask.from.name })} className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Tile><MessageIcon /></Tile>
        <div className="min-w-0">
          <h3 className="text-xl leading-snug font-medium break-words">{ask.from.name}</h3>
          {relation && <p className="leading-snug text-soft">{t(relation)}</p>}
        </div>
        {ask.phoneCode && (
          <p className={`ml-auto shrink-0 rounded-box px-3 py-1 tabular-nums ${otherPhone ? "bg-warn-soft text-warn" : "bg-accent-soft text-accent"}`}>
            {t("phoneCode", { code: ask.phoneCode })}
          </p>
        )}
      </div>
      {otherPhone && <p className="rounded-box bg-warn-soft px-4 py-3 wrap-anywhere text-warn">{t("otherPhone", { name: ask.from.name })}</p>}
      <p className={`${quoteStyle} whitespace-pre-wrap`}>{ask.text.trim()}</p>
      <p className="flex gap-2 text-soft [&>svg]:mt-0.5"><ClockIcon />{suggestedAt ? byTime(suggestedAt) : t("noHurry")}</p>
      {passed && <p className="rounded-box bg-warn-soft px-4 py-3 text-warn">{t("timePassed")}</p>}
      {problem && <Problem>{problem}</Problem>}

      {working && mode === "answer" && <p role="status" className="flex items-center gap-2 font-medium"><Spinner />{working}</p>}

      {!working && mode === "answer" && (
        <div className="flex flex-col gap-3">
          {suggestedAt && !passed && (
            <Button look="main" className="px-3! max-[380px]:px-1! max-[380px]:[&>svg]:hidden" onClick={() => sayYes(null)}><TickIcon />{yesByTime(suggestedAt)}</Button>
          )}
          <div className="grid grid-cols-[auto_1fr] gap-3">
            <Button className="px-3!" onClick={() => setMode("cannot")}>{t("cannot")}</Button>
            <Button look={suggestedAt && !passed ? "second" : "main"} className="px-3!" onClick={() => setMode("time")}>
              {t(suggestedAt && !passed ? "changeTime" : "yesPickTime")}
            </Button>
          </div>
        </div>
      )}

      {mode === "time" && (
        <>
          <TimePicker
            label={t("whenWillYou")}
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
