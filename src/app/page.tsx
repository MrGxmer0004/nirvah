"use client";

import { useEffect, useState } from "react";
import { AskScreen } from "@/components/AskScreen";
import { LanguageMenu } from "@/components/LanguageMenu";
import { NewAskCard } from "@/components/NewAskCard";
import { ShareLink } from "@/components/ShareLink";
import { SuggestedTime, type Suggestion } from "@/components/SuggestedTime";
import { CheckScreen } from "@/components/CheckScreen";
import { TaskScreen } from "@/components/TaskScreen";
import { ArrowLeftIcon, ArrowRightIcon, ClockIcon, PlusIcon, TickIcon } from "@/components/icons";
import { Accented, Button, Grey, Label, Problem, titleStyle } from "@/components/ui";
import { post } from "@/lib/api";
import { APP_NAME } from "@/lib/config";
import { fromIndia, inDays } from "@/lib/indiaTime";
import { useText } from "@/lib/language";
import { useOwner } from "@/lib/ownerStore";
import { syncReminders } from "@/lib/remind";
import { useAsks } from "@/lib/useAsks";
import { addTask, changeTask, openTask, removeTask, useOpenTaskId, useTasks } from "@/lib/taskStore";
import { shownTopic } from "@/lib/shownTask";
import { mustCheckFirst, newTask, taskState, type SavedTask, type TaskState } from "@/lib/tasks";
import type { LineKey } from "@/lib/words/en";

const STATUS: Record<TaskState, LineKey> = {
  needs_approval: "statusCheck",
  waiting: "statusAsked",
  stuck: "statusStuck",
  arranged: "statusArranged",
  ready_to_tell: "statusTell",
  closed: "statusKnow",
};

function statusOf(task: SavedTask): LineKey {
  const state = taskState(task);
  if (mustCheckFirst(task)) return "checkFirst";
  if (state === "closed" && task.tellMe === false) return "done";
  if (state === "arranged" && task.understood.tell) return "messageSent";
  return state === "needs_approval" && task.steps.length === 0 ? "onlyYou" : STATUS[state];
}

export default function Home() {
  const text = useText();
  const { t } = text;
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
  const waiting = text.waitingFor([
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
    <div lang={text.lang} className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-6 py-6">
      <header className="flex min-h-12 items-center justify-between gap-3">
        {task && taskState(task) !== "closed" && <Button className="px-4!" onClick={() => openTask("")}><ArrowLeftIcon />{t("allTasks")}</Button>}
        <p className="font-serif text-3xl tracking-tight">{APP_NAME}</p>
        {!task && <LanguageMenu />}
      </header>
      <main className="flex flex-1 flex-col gap-8">
        {!task && (
          <>
            {loading && (
              <div role="status" aria-label={t("checkingAsks")} className="flex flex-col gap-6">
                <Grey className="h-11 w-4/5" />
                <Grey className="h-80 w-full" />
              </div>
            )}
            {!loading && waiting && <h1 className={titleStyle}><Accented text={waiting} accent={t("waitingAccent")} /></h1>}
            {newAsks.length > 0 && (
              <section className="flex flex-col gap-3">
                <Label>{t("newAsks")}</Label>
                {newAsks.map((ask) => <NewAskCard key={ask.id} ask={ask} now={now} onAnswered={replace} />)}
              </section>
            )}
            {failed && (
              <div className="flex flex-col gap-3">
                <Problem>{t("asksFailed")}</Problem>
                <Button onClick={check}>{t("tryAgain")}</Button>
              </div>
            )}
            <TaskList title={t("stillOpen")} tasks={openTasks} />
            {!loading && (
              <div className={`flex flex-col ${boxOpen ? "gap-8" : "gap-3"}`}>
                {boxOpen ? (
                  <div onFocusCapture={() => setAdding(true)} onPointerDownCapture={() => setAdding(true)}>
                    <AskScreen
                      big={!waiting}
                      text={draftText}
                      onText={setDraftText}
                      onUnderstood={(transcript, understood) => {
                        // Family usually speaks the user's own language. It can be changed before the reply is made.
                        const created = { ...newTask(transcript, understood), language: text.language === "en-IN" ? "hi-IN" as const : text.language };
                        addTask(created);
                        setDraftText("");
                        setAdding(false);
                        setCheckingId(created.id);
                        openTask(created.id);
                      }}
                    />
                  </div>
                ) : (
                  <Button className="w-full" onClick={() => setAdding(true)}><PlusIcon />{t("addYourself")}</Button>
                )}
                <ShareLink intro={!waiting} onMade={() => setNewLink(true)} />
              </div>
            )}
            <TaskList title={t("finished")} tasks={tasks.filter((one) => taskState(one) === "closed")} />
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
  const { t, byTime } = useText();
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
                  <span className="flex gap-2 text-soft [&>svg]:mt-0.5"><ClockIcon />{byTime(task.promisedAt, true)}</span>
                )}
                {task.closedAt ? (
                  <span className="flex gap-2 text-good [&>svg]:mt-0.5"><TickIcon />{t(statusOf(task))}</span>
                ) : (
                  <span className={`rounded-box px-2.5 py-0.5 ${mustCheckFirst(task) ? "bg-warn-soft text-warn" : "bg-accent-soft text-accent"}`}>
                    {t(statusOf(task))}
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
