"use client";

import { useState } from "react";
import { useText } from "@/lib/language";
import { fullText, shownTopic } from "@/lib/shownTask";
import { updateAskOf } from "@/lib/useAsks";
import { changeTask, openTask } from "@/lib/taskStore";
import { useHelpAnswers } from "@/lib/useHelpAnswers";
import { useWide } from "@/lib/useLaptop";
import { canGetLink, closeTask, markDoneByUser, mustCheckFirst, replyForPage, taskState, topicOf, updateStep, type SavedStep, type SavedTask } from "@/lib/tasks";
import { CalendarButton } from "./CalendarButton";
import { CallForMe } from "./CallForMe";
import { FindOutHow } from "./FindOutHow";
import { ArrowLeftIcon, ClockIcon, TickIcon } from "./icons";
import { EditMessage, MessageCard } from "./MessageCard";
import { RemindMe } from "./RemindMe";
import { SensitiveAsk } from "./SensitiveAsk";
import { TellScreen } from "./TellScreen";
import { TimePicker } from "./TimePicker";
import { BigTick, Button, Card, Problem, Screen, quoteStyle, titleStyle } from "./ui";

const TITLES = {
  needs_approval: "titleCheck",
  waiting: "titleWaiting",
  stuck: "titleStuck",
  arranged: "titleArranged",
} as const;

// On a phone these two boxes are not there at all, so the parts follow each other as before.
const ONE_COLUMN = "contents lg:mx-auto lg:flex lg:w-full lg:max-w-160 lg:flex-col lg:gap-8";
const SIDE = "contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4";

export function TaskScreen({ task }: { task: SavedTask }) {
  const { t, byTime, problem: problemText } = useText();
  const [adding, setAdding] = useState(false);
  // The moment "Change the time" was pressed, while the picker is open.
  const [pickingSince, setPickingSince] = useState<number | null>(null);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState("");
  const state = taskState(task);
  useHelpAnswers(task);
  const wide = useWide();
  const name = task.understood.askedBy?.name ?? "";
  const words = fullText(task);
  const canRemind = task.promisedAt && !task.understood.sensitive;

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
      <Screen buttons={<Button look="main" onClick={() => openTask("")}><ArrowLeftIcon />{t("allTasks")}</Button>}>
        <Card className="flex flex-col gap-3 text-center">
          <BigTick />
          <h1 className={titleStyle}>{task.tellMe === false ? t("done") : t(task.call?.result?.outcome === "yes" && !task.doneByUser ? "nameKnows" : "doneKnows", { name })}</h1>
          <p className="break-words text-soft">{topicOf(task)}</p>
        </Card>
      </Screen>
    );
  }

  if (task.askId && mustCheckFirst(task)) return <div className={ONE_COLUMN}><SensitiveAsk task={task} askId={task.askId} name={name} /></div>;

  if (state === "ready_to_tell") {
    return (
      <div className={ONE_COLUMN}>
        {task.call && <CallForMe task={task} />}
        <TellScreen
          task={task}
          telling={working}
          onChange={(change) => changeTask(task.id, (current) => ({ ...current, ...change }))}
          onTold={() => finish(replyForPage(task))}
        />
        {problem && <Problem>{problem}</Problem>}
      </div>
    );
  }

  function addMessage(to: string, phone: string, text: string) {
    const step: SavedStep = { id: crypto.randomUUID(), purpose: "main", to, phone, text, state: "draft" };
    changeTask(task.id, (current) => ({ ...current, steps: [...current.steps, step] }));
    setAdding(false);
  }

  return (
    <div
      className="fade-in flex flex-1 flex-col gap-4 lg:grid lg:grid-cols-2 lg:content-start lg:items-start lg:gap-12"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || working) return;
        setPickingSince(null);
        setAdding(false);
      }}
    >
      <div className={SIDE}>
        <div>
          <h1 className={titleStyle}>{t(state === "arranged" && task.understood.tell ? "messageSent" : task.steps.length ? TITLES[state] : "onlyYou")}</h1>
          <p className="mt-1 break-words text-soft">
            {t("forName", { name })}{shownTopic(task) && `: ${shownTopic(task)}`}
          </p>
          {task.promisedAt && <p className="mt-1 flex gap-2 font-medium [&>svg]:mt-0.5"><ClockIcon />{byTime(task.promisedAt)}</p>}
        </div>
        {task.understood.sensitive && (
          <Card aria-label={t("whatTheyWrote", { name })}>
            <p className={`${quoteStyle} whitespace-pre-wrap`}>{task.transcript.trim()}</p>
          </Card>
        )}
        {words && (
          <Card>
            <h2 className="text-soft">{t("fullText")}</h2>
            <p className="break-words whitespace-pre-wrap">{words}</p>
          </Card>
        )}
        {canRemind && (wide || !task.remind) && <RemindMe task={task} />}
        {task.promisedAt && pickingSince === null && (
          <div className="grid grid-cols-2 gap-3">
            <Button className="px-3!" onClick={() => setPickingSince(Date.now())}>{t("changeTime")}</Button>
            {/* A calendar entry rings too, and a sensitive ask never gets a reminder. */}
            {!task.understood.sensitive && <CalendarButton key={task.promisedAt} name={name} summary={topicOf(task)} promisedAt={task.promisedAt} />}
          </div>
        )}
        {pickingSince !== null && (
          <Card>
            <TimePicker
              label={task.askId ? t("newTimeSeen", { name }) : t("newTime")}
              start={task.promisedAt ?? null}
              now={pickingSince}
              working={working}
              onPick={changeTime}
              onCancel={() => setPickingSince(null)}
            />
          </Card>
        )}
        {problem && <Problem>{problem}</Problem>}
      </div>
      <div className={SIDE}>
        {task.steps.map((step) => (
          <MessageCard
            key={step.id}
            step={step}
            tells={task.understood.tell !== undefined}
            linked={canGetLink(task)}
            onAction={(action) => changeTask(task.id, (current) => updateStep(current, step.id, action))}
          />
        ))}
        <FindOutHow task={task} />
        <CallForMe task={task} />
        {canRemind && task.remind && !wide && <RemindMe task={task} />}
        {task.steps.length === 0 && !adding && (
          <>
            <Card>
              <p>{t(task.tellMe === false ? "pageSaysDone" : "hearsDone", { name })}</p>
            </Card>
            <div className="mt-auto flex flex-col gap-3">
              <Button look="main" disabled={working} onClick={markDone}><TickIcon />{t("iveDoneIt")}</Button>
              <Button onClick={() => openTask("")}>{t("notYet")}</Button>
              <Button look="quiet" onClick={() => setAdding(true)}>{t("writeMessage")}</Button>
            </div>
          </>
        )}
        {task.askId && task.steps.length > 0 && (
          <Button look={state === "arranged" ? "main" : "second"} disabled={working} onClick={markDone}><TickIcon />{t("itsDone")}</Button>
        )}
        {adding && (
          <EditMessage
            title={t("writeMessage")}
            step={{ to: "", phone: "", text: "", state: "draft" }}
            onSave={addMessage}
            onCancel={() => setAdding(false)}
          />
        )}
      </div>
    </div>
  );
}
