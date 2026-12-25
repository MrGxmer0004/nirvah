"use client";

import { useState } from "react";
import { changeTask, openTask } from "@/lib/taskStore";
import { closeTask, markDoneByUser, taskState, updateStep, type SavedStep, type SavedTask } from "@/lib/tasks";
import { EditMessage, MessageCard } from "./MessageCard";
import { TellScreen } from "./TellScreen";
import { Button, Card } from "./ui";

const TITLES = {
  needs_approval: "Check each message",
  waiting: "Waiting for an answer",
  stuck: "Someone can't do it",
};

export function TaskScreen({ task }: { task: SavedTask }) {
  const [adding, setAdding] = useState(false);
  const state = taskState(task);
  const name = task.understood.askedBy?.name ?? "";

  if (state === "closed") {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl leading-tight font-bold">Done. {name} knows.</h1>
        <p className="text-soft">{task.understood.summary}</p>
      </div>
    );
  }

  if (state === "ready_to_tell") {
    return (
      <TellScreen
        task={task}
        onChange={(change) => changeTask(task.id, (current) => ({ ...current, ...change }))}
        onTold={() => changeTask(task.id, closeTask)}
      />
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
        <p className="mt-1 text-soft">For {name}: {task.understood.summary}</p>
      </div>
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
            <p>When it&apos;s done, {name} gets to hear about it.</p>
            <div className="grid grid-cols-2 gap-3">
              <Button onClick={() => openTask("")}>Not yet</Button>
              <Button look="main" onClick={() => changeTask(task.id, markDoneByUser)}>I&apos;ve done it</Button>
            </div>
          </Card>
          <Button look="quiet" onClick={() => setAdding(true)}>Write a message</Button>
        </>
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
