"use client";

import { useEffect, useState } from "react";
import { AskScreen } from "@/components/AskScreen";
import { LanguageMenu } from "@/components/LanguageMenu";
import { NewAskCard } from "@/components/NewAskCard";
import { ShareLink } from "@/components/ShareLink";
import { SuggestedTime, type Suggestion } from "@/components/SuggestedTime";
import { CheckScreen } from "@/components/CheckScreen";
import { TaskScreen } from "@/components/TaskScreen";
import { ArrowLeftIcon, ArrowRightIcon, ClockIcon, PlusIcon, ShareIcon, TickIcon } from "@/components/icons";
import { Accented, Button, Grey, Label, Problem, titleStyle } from "@/components/ui";
import { post } from "@/lib/api";
import { APP_NAME } from "@/lib/config";
import { fromIndia, inDays } from "@/lib/indiaTime";
import { useText } from "@/lib/language";
import { useOwner } from "@/lib/ownerStore";
import { syncReminders } from "@/lib/remind";
import { isOtherPhone } from "@/lib/asks";
import { useAsks } from "@/lib/useAsks";
import { useWide } from "@/lib/useLaptop";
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

/** On a PC everything sits in the middle, at most 1120 px wide. */
const WIDTH = "lg:mx-auto lg:w-full lg:max-w-280 lg:px-10";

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
  const [sharing, setSharing] = useState(false);
  const wide = useWide();

  // A changed or finished task changes its reminders too. Tasks without reminders never leave the phone.
  useEffect(() => void syncReminders(), [tasks]);

  const newAsks = asks.filter((ask) => ask.status === "new");
  const openTasks = tasks.filter((one) => taskState(one) !== "closed");
  const waiting = text.waitingFor([
    ...newAsks.map((ask) => ask.from.name),
    ...openTasks.flatMap((one) => one.understood.askedBy?.name ?? []),
  ]);

  // On a PC there is room for it next to the list.
  const boxOpen = wide || !waiting || adding || draftText.trim() !== "";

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
    <div lang={text.lang} className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-6 py-6 lg:max-w-none lg:gap-10 lg:p-0 lg:pb-12">
      <header className="contents lg:block lg:border-b lg:border-line lg:bg-card">
        <div className={`flex min-h-12 items-center justify-between gap-3 lg:justify-start lg:py-3 ${WIDTH}`}>
          {task && taskState(task) !== "closed" && <Button className="px-4! lg:self-center" onClick={() => openTask("")}><ArrowLeftIcon />{t("allTasks")}</Button>}
          <p className="font-serif text-3xl tracking-tight lg:order-first lg:mr-6">{APP_NAME}</p>
          {(!task || wide) && <div className="contents lg:ml-auto lg:block"><LanguageMenu /></div>}
          {wide && (
            <Button className="self-center" onClick={() => { openTask(""); setSharing(true); }}><ShareIcon />{t("shareMyLink")}</Button>
          )}
        </div>
      </header>
      <main className={`flex flex-1 flex-col gap-8 ${WIDTH} ${task ? "" : "lg:grid lg:grid-cols-2 lg:grid-rows-[auto_auto_auto_1fr] lg:items-start lg:gap-x-16"}`}>
        {!task && (
          <>
            <div className="contents lg:col-start-2 lg:flex lg:flex-col lg:gap-8 lg:empty:hidden">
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
                  {newAsks.map((ask) => <NewAskCard key={ask.id} ask={ask} otherPhone={isOtherPhone(ask, asks)} now={now} onAnswered={replace} />)}
                </section>
              )}
              {failed && (
                <div className="flex flex-col gap-3">
                  <Problem>{t("asksFailed")}</Problem>
                  <Button onClick={check}>{t("tryAgain")}</Button>
                </div>
              )}
              <TaskList title={t("stillOpen")} tasks={openTasks} />
              {wide && !loading && !waiting && <HowItWorks />}
            </div>
            {!loading && (
              <div className="lg:col-start-1 lg:row-span-4 lg:row-start-1">
                {boxOpen ? (
                  <div onFocusCapture={() => setAdding(true)} onPointerDownCapture={() => setAdding(true)}>
                    <AskScreen
                      // Further down a phone the box takes the focus when it opens. On a PC it is always there.
                      big={!waiting || wide}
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
              </div>
            )}
            {/* On a PC the button for this is at the top of the page. */}
            {!loading && (!wide || !waiting || sharing) && (
              // Two buttons under each other sit closer together than two parts of the page.
              <div className={`lg:col-start-2 lg:mt-0 ${boxOpen ? "" : "-mt-5"}`}>
                <ShareLink intro={!waiting} open={sharing} onOpen={setSharing} onMade={() => setNewLink(true)} />
              </div>
            )}
            <div className="contents lg:col-start-2 lg:block lg:empty:hidden">
              <TaskList title={t("finished")} tasks={tasks.filter((one) => taskState(one) === "closed")} />
            </div>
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

/** For the empty half of a PC screen, before there is a first task. */
function HowItWorks() {
  const { t } = useText();
  return (
    <section className="flex flex-col gap-5 rounded-box border border-line bg-card p-8">
      <h2 className="font-serif text-[1.75rem] leading-tight">{t("howWorks")}</h2>
      <ol className="flex flex-col gap-5">
        {(["howWorksSay", "howWorksSend", "howWorksTell"] as const).map((line, i) => (
          <li key={line} className="flex gap-4">
            <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft font-medium text-accent">{i + 1}</span>
            <span className="pt-1">{t(line)}</span>
          </li>
        ))}
      </ol>
    </section>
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
              className={`flex min-h-12 w-full items-center gap-3 rounded-box border border-line px-4 py-3 cursor-pointer text-left transition duration-100 hover:border-accent hover:bg-good-soft active:scale-[0.98] active:bg-accent-soft motion-reduce:active:scale-100 ${task.closedAt ? "text-soft" : "bg-card"}`}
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
