"use client";

import { useState } from "react";
import { problemText } from "@/lib/api";
import { dayAndTime } from "@/lib/indiaTime";
import { updateAskOf } from "@/lib/useAsks";
import { changeTask, openTask } from "@/lib/taskStore";
import { closeTask, markDoneByUser, mustCheckFirst, taskState, updateStep, type SavedStep, type SavedTask } from "@/lib/tasks";
import { EditMessage, MessageCard } from "./MessageCard";
import { SensitiveAsk } from "./SensitiveAsk";
import { TellScreen } from "./TellScreen";
import { TimePicker } from "./TimePicker";
import { Button, Card, Problem } from "./ui";

const TITLES = {
  needs_approval: "Check each message",
  waiting: "Waiting for an answer",
  stuck: "Someone can't do it",
  arranged: "Everyone said yes",
};

export function TaskScreen({ task }: { task: SavedTask }) {
  const [adding, setAdding] = useState(false);
  // The moment "Change the time" was pressed, while the picker is open.
  const [pickingSince, setPickingSince] = useState<number | null>(null);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState("");
  const state = taskState(task);
  const name = task.understood.askedBy?.name ?? "";

  /** Tells the asker's page first, so the two never disagree. */
  async function save(update: () => Promise<void>, change: (current: SavedTask) => SavedTask) {
    if (working) return;
    setWorking(true);
    setProblem("");
    try {
      await update();
      changeTask(task.id, change);
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setWorking(false);
    }
  }

  const finish = (replyText: string | null) =>
    save(
      async () => {
        if (task.askId) await updateAskOf(task.askId, { action: "done", replyText });
      },
      (current) => closeTask(markDoneByUser(current)),
    );

  // Someone who did not ask to be told sees "Done" on their page, and nothing more is needed.
  const markDone = () => (task.askId && !task.tellMe ? finish(null) : changeTask(task.id, markDoneByUser));

  const changeTime = async (promisedAt: string) => {
    await save(
      async () => {
        if (task.askId) await updateAskOf(task.askId, { action: "change_time", promisedAt });
      },
      (current) => ({ ...current, promisedAt }),
    );
    setPickingSince(null);
  };

  if (state === "closed") {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl leading-tight font-bold">{task.tellMe === false ? "Done." : `Done. ${name} knows.`}</h1>
        <p className="text-soft">{task.understood.summary}</p>
      </div>
    );
  }

  if (task.askId && mustCheckFirst(task)) return <SensitiveAsk task={task} askId={task.askId} name={name} />;

  if (state === "ready_to_tell") {
    return (
      <>
        <TellScreen
          task={task}
          telling={working}
          onChange={(change) => changeTask(task.id, (current) => ({ ...current, ...change }))}
          onTold={finish}
        />
        {problem && <Problem>{problem}</Problem>}
      </>
    );
  }

  function addMessage(to: string, phone: string, text: string) {
    const step: SavedStep = { id: crypto.randomUUID(), purpose: "main", to, phone, text, state: "draft" };
    changeTask(task.id, (current) => ({ ...current, steps: [...current.steps, step] }));
    setAdding(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-3xl leading-tight font-bold">{task.steps.length ? TITLES[state] : "Only you can do this one"}</h1>
        <p className="mt-1 break-words text-soft">
          For {name}{task.understood.sensitive ? "" : `: ${task.understood.summary}`}
        </p>
        {task.promisedAt && <p className="font-semibold">By {dayAndTime(task.promisedAt)}</p>}
      </div>
      {task.understood.sensitive && (
        <Card aria-label={`What ${name} wrote`}>
          <p className="text-xl break-words whitespace-pre-wrap">{task.transcript.trim()}</p>
        </Card>
      )}
      {task.promisedAt && pickingSince === null && (
        <Button className="self-start" onClick={() => setPickingSince(Date.now())}>Change the time</Button>
      )}
      {pickingSince !== null && (
        <Card>
          <TimePicker
            label={task.askId ? `New time. ${name} will see it.` : "New time"}
            start={task.promisedAt ?? null}
            now={pickingSince}
            working={working}
            onPick={changeTime}
            onCancel={() => setPickingSince(null)}
          />
        </Card>
      )}
      {problem && <Problem>{problem}</Problem>}
      {task.steps.map((step) => (
        <MessageCard
          key={step.id}
          step={step}
          onAction={(action) => changeTask(task.id, (current) => updateStep(current, step.id, action))}
        />
      ))}
      {task.steps.length === 0 && !adding && (
        <>
          <Card className="flex flex-col gap-4">
            <p>{task.tellMe === false ? `${name}'s page will say "Done".` : `When it's done, ${name} gets to hear about it.`}</p>
            <div className="grid grid-cols-2 gap-3">
              <Button onClick={() => openTask("")}>Not yet</Button>
              <Button look="main" disabled={working} onClick={markDone}>I&apos;ve done it</Button>
            </div>
          </Card>
          <Button look="quiet" onClick={() => setAdding(true)}>Write a message</Button>
        </>
      )}
      {task.askId && task.steps.length > 0 && (
        <Button look={state === "arranged" ? "main" : "second"} disabled={working} onClick={markDone}>It&apos;s done</Button>
      )}
      {adding && (
        <EditMessage
          title="Write a message"
          step={{ to: "", phone: "", text: "", state: "draft" }}
          onSave={addMessage}
          onCancel={() => setAdding(false)}
        />
      )}
    </div>
  );
}
