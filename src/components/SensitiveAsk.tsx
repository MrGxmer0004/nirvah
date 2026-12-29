"use client";

import { useState } from "react";
import { useText } from "@/lib/language";
import { changeTask, openTask, removeTask } from "@/lib/taskStore";
import type { SavedTask } from "@/lib/tasks";
import { updateAskOf } from "@/lib/useAsks";
import { CannotForm } from "./CannotForm";
import { TickIcon } from "./icons";
import { Button, Card, Problem, Screen, quoteStyle, titleStyle } from "./ui";

/** An ask for a code, password or money. Nothing can be marked done until the user has checked who sent it. */
export function SensitiveAsk({ task, askId, name }: { task: SavedTask; askId: string; name: string }) {
  const { t, problem: problemText } = useText();
  const [saying, setSaying] = useState(false);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState("");

  async function decline(replyText: string | null) {
    setWorking(true);
    setProblem("");
    try {
      await updateAskOf(askId, { action: "decline", replyText });
      // The asker's page now says no, so there is nothing left to do here.
      removeTask(task.id);
      openTask("");
    } catch (error) {
      setProblem(problemText(error));
      setWorking(false);
    }
  }

  return (
    <Screen
      buttons={!saying && (
        <>
          <Button look="main" onClick={() => changeTask(task.id, (current) => ({ ...current, checked: true }))}>
            <TickIcon />{t("reallyThem")}
          </Button>
          <Button onClick={() => setSaying(true)}>{t("cannotDo")}</Button>
        </>
      )}
    >
      <div>
        <h1 className={titleStyle}>{t("checkFirst")}</h1>
        <p className="mt-1 break-words text-soft">{t("forName", { name })}</p>
      </div>
      <Problem>{t("sensitiveNote")}</Problem>
      <Card aria-label={t("whatTheyWrote", { name })}>
        <p className={`${quoteStyle} whitespace-pre-wrap`}>{task.transcript.trim()}</p>
      </Card>
      {problem && <Problem>{problem}</Problem>}
      {saying && <Card><CannotForm name={name} working={working} onTell={decline} onBack={() => setSaying(false)} /></Card>}
    </Screen>
  );
}
