"use client";

import { useState } from "react";
import { AskScreen } from "@/components/AskScreen";
import { NewAskCard } from "@/components/NewAskCard";
import { ShareLink } from "@/components/ShareLink";
import { SuggestedTime, type Suggestion } from "@/components/SuggestedTime";
import { CheckScreen } from "@/components/CheckScreen";
import { TaskScreen } from "@/components/TaskScreen";
import { Accented, Button, Label, Problem, titleStyle } from "@/components/ui";
import { post } from "@/lib/api";
import { APP_NAME } from "@/lib/config";
import { dayAndTime, fromIndia, inDays } from "@/lib/indiaTime";
import { useOwner } from "@/lib/ownerStore";
import { useAsks } from "@/lib/useAsks";
import { addTask, changeTask, openTask, removeTask, useOpenTaskId, useTasks } from "@/lib/taskStore";
import { mustCheckFirst, newTask, taskState, type SavedTask, type TaskState } from "@/lib/tasks";

const STATUS: Record<TaskState, string> = {
  needs_approval: "Messages to check",
  waiting: "Asked, not confirmed yet",
  stuck: "Needs someone else",
  arranged: "They said yes, not done yet",
  ready_to_tell: "Confirmed, tell them",
  closed: "They know",
};

function statusOf(task: SavedTask): string {
  const state = taskState(task);
  if (mustCheckFirst(task)) return "Check this one first";
  if (state === "closed" && task.tellMe === false) return "Done";
  return state === "needs_approval" && task.steps.length === 0 ? "Only you can do this one" : STATUS[state];
}

/** "Mummy and Rohan are waiting on you", with each person named once. */
function waitingLine(names: string[]): string {
  const people = [...new Map(names.map((name) => [name.trim().toLowerCase(), name.trim()])).values()];
  if (people.length === 0) return "";
  if (people.length === 1) return `${people[0]} is waiting on you`;
  if (people.length > 3) return `${people[0]}, ${people[1]} and ${people.length - 2} others are waiting on you`;
  return `${people.slice(0, -1).join(", ")} and ${people.at(-1)} are waiting on you`;
}

export default function Home() {
  const tasks = useTasks();
  const openId = useOpenTaskId();
  const [checkingId, setCheckingId] = useState("");
  const [draftText, setDraftText] = useState("");
  const [working, setWorking] = useState(false);
  const [timing, setTiming] = useState<(Suggestion & { taskId: string }) | null>(null);
  const task = tasks.find((one) => one.id === openId);
  const { ownerKey } = useOwner();
  const { asks, now, failed, check, replace } = useAsks(ownerKey, !task);

  const newAsks = asks.filter((ask) => ask.status === "new");
  const openTasks = tasks.filter((one) => taskState(one) !== "closed");
  const waiting = waitingLine([
    ...newAsks.map((ask) => ask.from.name),
    ...openTasks.flatMap((one) => one.understood.askedBy?.name ?? []),
  ]);

  async function findTime({ id, understood }: SavedTask) {
    setWorking(true);
    const asked = Date.now();
    // Any time can be changed, so a failed suggestion still leaves something to start from.
    const suggestion = await post<{ at: string; reason: string }>("/api/suggest-time", {
      summary: understood.summary,
      dueSpoken: understood.dueSpoken,
    }).catch(() => ({ at: fromIndia(`${inDays(1, asked)}T18:00`)!, reason: "Change it if it doesn't suit you." }));
    setTiming({ ...suggestion, taskId: id, now: asked });
    setCheckingId("");
    setWorking(false);
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-6 py-6">
      <header className="flex min-h-12 items-center justify-between">
        <p className="font-serif text-3xl tracking-tight">{APP_NAME}</p>
        {task && <Button look="quiet" className="-mr-5" onClick={() => openTask("")}>All tasks</Button>}
      </header>
      <main className="flex flex-col gap-8">
        {!task && (
          <>
            {waiting && <h1 className={titleStyle}><Accented text={waiting} accent="waiting on you" /></h1>}
            {newAsks.length > 0 && (
              <section className="flex flex-col gap-3">
                <Label>New asks</Label>
                {newAsks.map((ask) => <NewAskCard key={ask.id} ask={ask} now={now} onAnswered={replace} />)}
              </section>
            )}
            {failed && (
              <div className="flex flex-col gap-3">
                <Problem>New asks could not be checked.</Problem>
                <Button onClick={check}>Try again</Button>
              </div>
            )}
            <ShareLink />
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
            <TaskList title="Still open" tasks={openTasks} />
            <TaskList title="Finished" tasks={tasks.filter((one) => taskState(one) === "closed")} />
          </>
        )}
        {task && checkingId === task.id && (
          <CheckScreen
            understood={task.understood}
            working={working}
            onRight={() => findTime(task)}
            onWrong={() => {
              setDraftText(task.transcript);
              setCheckingId("");
              openTask("");
              removeTask(task.id);
            }}
          />
        )}
        {task && timing?.taskId === task.id && (
          <SuggestedTime
            suggestion={timing}
            dueSpoken={task.understood.dueSpoken}
            onPick={(promisedAt) => {
              changeTask(task.id, (current) => ({ ...current, promisedAt }));
              setTiming(null);
            }}
          />
        )}
        {task && checkingId !== task.id && timing?.taskId !== task.id && <TaskScreen key={task.id} task={task} />}
      </main>
    </div>
  );
}

function TaskList({ title, tasks }: { title: string; tasks: SavedTask[] }) {
  if (tasks.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <Label>{title}</Label>
      <ul className="flex flex-col gap-3">
        {tasks.map((task) => (
          <li key={task.id}>
            <button
              type="button"
              onClick={() => openTask(task.id)}
              className="min-h-12 w-full rounded-box border border-line bg-card px-4 py-3 text-left"
            >
              <span className="block font-medium break-words">
                {task.understood.askedBy?.name}: {task.understood.summary}
              </span>
              {task.promisedAt && !task.closedAt && <span className="block">By {dayAndTime(task.promisedAt)}</span>}
              <span className="block text-soft">{statusOf(task)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
