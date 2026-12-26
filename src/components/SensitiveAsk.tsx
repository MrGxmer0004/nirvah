"use client";

import { useState } from "react";
import { problemText } from "@/lib/api";
import { changeTask, openTask, removeTask } from "@/lib/taskStore";
import type { SavedTask } from "@/lib/tasks";
import { updateAskOf } from "@/lib/useAsks";
import { CannotForm } from "./CannotForm";
import { Button, Card, Problem } from "./ui";

/** An ask for a code, password or money. Nothing can be marked done until the user has checked who sent it. */
export function SensitiveAsk({ task, askId, name }: { task: SavedTask; askId: string; name: string }) {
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
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-3xl leading-tight font-bold">Check this one first</h1>
        <p className="mt-1 break-words text-soft">For {name}</p>
      </div>
      <Problem>This asks for a code, password or money. Call them first to check it&apos;s really them.</Problem>
      <Card aria-label={`What ${name} wrote`}>
        <p className="text-xl break-words whitespace-pre-wrap">{task.transcript.trim()}</p>
      </Card>
      {problem && <Problem>{problem}</Problem>}
      {saying ? (
        <Card><CannotForm name={name} working={working} onTell={decline} onBack={() => setSaying(false)} /></Card>
      ) : (
        <>
          <Button look="main" onClick={() => changeTask(task.id, (current) => ({ ...current, checked: true }))}>
            I&apos;ve checked, it&apos;s really them
          </Button>
          <Button onClick={() => setSaying(true)}>I can&apos;t do this</Button>
        </>
      )}
    </div>
  );
}
