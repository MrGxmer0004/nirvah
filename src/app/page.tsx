"use client";

import { useState } from "react";
import { AskScreen } from "@/components/AskScreen";
import { CheckScreen } from "@/components/CheckScreen";
import { TaskScreen } from "@/components/TaskScreen";
import { Button } from "@/components/ui";
import { APP_NAME } from "@/lib/config";
import { addTask, openTask, removeTask, useOpenTaskId, useTasks } from "@/lib/taskStore";
import { newTask, taskState, type SavedTask, type TaskState } from "@/lib/tasks";

const STATUS: Record<TaskState, string> = {
  needs_approval: "Messages to check",
  waiting: "Asked, not confirmed yet",
  stuck: "Needs someone else",
  ready_to_tell: "Confirmed, tell them",
  closed: "They know",
};

function statusOf(task: SavedTask): string {
  const state = taskState(task);
  return state === "needs_approval" && task.steps.length === 0 ? "Only you can do this one" : STATUS[state];
}

export default function Home() {
  const tasks = useTasks();
  const openId = useOpenTaskId();
  const [checkingId, setCheckingId] = useState("");
  const [draftText, setDraftText] = useState("");
  const task = tasks.find((one) => one.id === openId);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-5 py-6">
      <header className="flex min-h-12 items-center justify-between">
        <p className="text-xl font-bold text-accent">{APP_NAME}</p>
        {task && <Button look="quiet" onClick={() => openTask("")}>All tasks</Button>}
      </header>
      <main className="flex flex-col gap-8">
        {!task && (
          <>
            <AskScreen
              initialText={draftText}
              onUnderstood={(transcript, understood) => {
                const created = newTask(transcript, understood);
                addTask(created);
                setDraftText("");
                setCheckingId(created.id);
                openTask(created.id);
              }}
            />
            <TaskList title="Still open" tasks={tasks.filter((one) => taskState(one) !== "closed")} />
            <TaskList title="Finished" tasks={tasks.filter((one) => taskState(one) === "closed")} />
          </>
        )}
        {task && checkingId === task.id && (
          <CheckScreen
            understood={task.understood}
            onRight={() => setCheckingId("")}
            onWrong={() => {
              setDraftText(task.transcript);
              setCheckingId("");
              openTask("");
              removeTask(task.id);
            }}
          />
        )}
        {task && checkingId !== task.id && <TaskScreen key={task.id} task={task} />}
      </main>
    </div>
  );
}

function TaskList({ title, tasks }: { title: string; tasks: SavedTask[] }) {
  if (tasks.length === 0) return null;
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold">{title}</h2>
      <ul className="flex flex-col gap-3">
        {tasks.map((task) => (
          <li key={task.id}>
            <button
              type="button"
              onClick={() => openTask(task.id)}
              className="min-h-12 w-full rounded-2xl border border-line bg-card px-4 py-3 text-left"
            >
              <span className="block font-semibold">
                {task.understood.askedBy?.name}: {task.understood.summary}
              </span>
              <span className="block text-soft">{statusOf(task)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
