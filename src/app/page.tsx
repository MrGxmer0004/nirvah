"use client";

import { useEffect, useState } from "react";
import { AskScreen } from "@/components/AskScreen";
import { NewAskCard } from "@/components/NewAskCard";
import { ShareLink } from "@/components/ShareLink";
import { SuggestedTime, type Suggestion } from "@/components/SuggestedTime";
import { CheckScreen } from "@/components/CheckScreen";
import { TaskScreen } from "@/components/TaskScreen";
import { ArrowLeftIcon, ArrowRightIcon, ClockIcon, PlusIcon, TickIcon } from "@/components/icons";
import { Accented, Button, Grey, Label, Problem, titleStyle } from "@/components/ui";
import { post } from "@/lib/api";
import { APP_NAME } from "@/lib/config";
import { fromIndia, inDays, shortDayAndTime } from "@/lib/indiaTime";
import { useOwner } from "@/lib/ownerStore";
import { syncReminders } from "@/lib/remind";
import { useAsks } from "@/lib/useAsks";
import { addTask, changeTask, openTask, removeTask, useOpenTaskId, useTasks } from "@/lib/taskStore";
import { shownTopic } from "@/lib/shownTask";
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
  if (state === "arranged" && task.understood.tell) return "Message sent";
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
  const { asks, now, failed, checking, check, replace } = useAsks(ownerKey, !task);
  // A link made just now has no asks to wait for.
  const [newLink, setNewLink] = useState(false);
  const loading = checking && !newLink;
  // The box closes while something is waiting, but never once the user has started on it.
  const [adding, setAdding] = useState(false);

  // A changed or finished task changes its reminders too. Tasks without reminders never leave the phone.
  useEffect(() => void syncReminders(), [tasks]);

  const newAsks = asks.filter((ask) => ask.status === "new");
  const openTasks = tasks.filter((one) => taskState(one) !== "closed");
  const waiting = waitingLine([
    ...newAsks.map((ask) => ask.from.name),
    ...openTasks.flatMap((one) => one.understood.askedBy?.name ?? []),
  ]);

  const boxOpen = !waiting || adding || draftText.trim() !== "";

  async function findTime({ id, understood }: SavedTask) {
    setWorking(true);
    const asked = Date.now();
    // Any time can be changed, so a failed suggestion still leaves something to start from.
    const suggestion = await post<{ at: string | null; reason: string }>("/api/suggest-time", {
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
        {task && taskState(task) !== "closed" && <Button className="px-4!" onClick={() => openTask("")}><ArrowLeftIcon />All tasks</Button>}
        <p className="font-serif text-3xl tracking-tight">{APP_NAME}</p>
      </header>
      <main className="flex flex-1 flex-col gap-8">
        {!task && (
          <>
            {loading && (
              <div role="status" aria-label="Checking for new asks" className="flex flex-col gap-6">
                <Grey className="h-11 w-4/5" />
                <Grey className="h-80 w-full" />
              </div>
            )}
            {!loading && waiting && <h1 className={titleStyle}><Accented text={waiting} accent="waiting on you" /></h1>}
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
            <TaskList title="Still open" tasks={openTasks} />
            {!loading && (
              <div className={`flex flex-col ${boxOpen ? "gap-8" : "gap-3"}`}>
                {boxOpen ? (
                  <div onFocusCapture={() => setAdding(true)} onPointerDownCapture={() => setAdding(true)}>
                    <AskScreen
                      big={!waiting}
                      text={draftText}
                      onText={setDraftText}
                      onUnderstood={(transcript, understood) => {
                        const created = newTask(transcript, understood);
                        addTask(created);
                        setDraftText("");
                        setAdding(false);
                        setCheckingId(created.id);
                        openTask(created.id);
                      }}
                    />
                  </div>
                ) : (
                  <Button className="w-full" onClick={() => setAdding(true)}><PlusIcon />Add something yourself</Button>
                )}
                <ShareLink intro={!waiting} onMade={() => setNewLink(true)} />
              </div>
            )}
            <TaskList title="Finished" tasks={tasks.filter((one) => taskState(one) === "closed")} />
          </>
        )}
        {task && checkingId === task.id && (
          <CheckScreen
            task={task}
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
              className={`flex min-h-12 w-full items-center gap-3 rounded-box border border-line px-4 py-3 text-left transition duration-100 active:scale-[0.98] active:bg-accent-soft motion-reduce:active:scale-100 ${task.closedAt ? "text-soft" : "bg-card"}`}
            >
              <span className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
                <span className="w-full break-words">
                  <span className={task.closedAt ? "block font-medium" : "block text-xl leading-snug font-bold"}>{task.understood.askedBy?.name}</span>
                  {shownTopic(task)}
                </span>
                {task.promisedAt && !task.closedAt && (
                  <span className="flex gap-2 text-soft [&>svg]:mt-0.5"><ClockIcon />By {shortDayAndTime(task.promisedAt)}</span>
                )}
                {task.closedAt ? (
                  <span className="flex gap-2 text-good [&>svg]:mt-0.5"><TickIcon />{statusOf(task)}</span>
                ) : (
                  <span className={`rounded-box px-2.5 py-0.5 ${mustCheckFirst(task) ? "bg-warn-soft text-warn" : "bg-accent-soft text-accent"}`}>
                    {statusOf(task)}
                  </span>
                )}
              </span>
              <span className={task.closedAt ? "" : "text-accent"}><ArrowRightIcon /></span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
