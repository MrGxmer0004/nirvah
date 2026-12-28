"use client";

import { useState } from "react";
import { problemText } from "@/lib/api";
import { dayAndTime } from "@/lib/indiaTime";
import { fullText, shownTopic } from "@/lib/shownTask";
import { updateAskOf } from "@/lib/useAsks";
import { changeTask, openTask } from "@/lib/taskStore";
import { closeTask, markDoneByUser, mustCheckFirst, replyForPage, taskState, topicOf, updateStep, type SavedStep, type SavedTask } from "@/lib/tasks";
import { CalendarButton } from "./CalendarButton";
import { CallForMe } from "./CallForMe";
import { ArrowLeftIcon, ClockIcon, TickIcon } from "./icons";
import { EditMessage, MessageCard } from "./MessageCard";
import { RemindMe } from "./RemindMe";
import { SensitiveAsk } from "./SensitiveAsk";
import { TellScreen } from "./TellScreen";
import { TimePicker } from "./TimePicker";
import { BigTick, Button, Card, Problem, Screen, quoteStyle, titleStyle } from "./ui";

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
  const words = fullText(task);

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
      <Screen buttons={<Button look="main" onClick={() => openTask("")}><ArrowLeftIcon />All tasks</Button>}>
        <Card className="flex flex-col gap-3 text-center">
          <BigTick />
          <h1 className={titleStyle}>{task.tellMe === false ? "Done." : `${task.call?.result?.outcome === "yes" && !task.doneByUser ? "" : "Done. "}${name} knows.`}</h1>
          <p className="break-words text-soft">{topicOf(task)}</p>
        </Card>
      </Screen>
    );
  }

  if (task.askId && mustCheckFirst(task)) return <SensitiveAsk task={task} askId={task.askId} name={name} />;

  if (state === "ready_to_tell") {
    return (
      <>
        {task.call && <CallForMe task={task} />}
        <TellScreen
          task={task}
          telling={working}
          onChange={(change) => changeTask(task.id, (current) => ({ ...current, ...change }))}
          onTold={() => finish(replyForPage(task))}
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
    <div className="fade-in flex flex-1 flex-col gap-4">
      <div>
        <h1 className={titleStyle}>{state === "arranged" && task.understood.tell ? "Message sent" : task.steps.length ? TITLES[state] : "Only you can do this one"}</h1>
        <p className="mt-1 break-words text-soft">
          For {name}{shownTopic(task) && `: ${shownTopic(task)}`}
        </p>
        {task.promisedAt && <p className="mt-1 flex gap-2 font-medium [&>svg]:mt-0.5"><ClockIcon />By {dayAndTime(task.promisedAt)}</p>}
      </div>
      {task.understood.sensitive && (
        <Card aria-label={`What ${name} wrote`}>
          <p className={`${quoteStyle} whitespace-pre-wrap`}>{task.transcript.trim()}</p>
        </Card>
      )}
      {words && (
        <Card>
          <h2 className="text-soft">Full text</h2>
          <p className="break-words whitespace-pre-wrap">{words}</p>
        </Card>
      )}
      {task.promisedAt && pickingSince === null && (
        <div className="grid grid-cols-2 gap-3">
          <Button className="px-3!" onClick={() => setPickingSince(Date.now())}>Change time</Button>
          {/* A calendar entry rings too, and a sensitive ask never gets a reminder. */}
          {!task.understood.sensitive && <CalendarButton key={task.promisedAt} name={name} summary={topicOf(task)} promisedAt={task.promisedAt} />}
        </div>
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
          tells={task.understood.tell !== undefined}
          onAction={(action) => changeTask(task.id, (current) => updateStep(current, step.id, action))}
        />
      ))}
      <CallForMe task={task} />
      {task.promisedAt && !task.understood.sensitive && <RemindMe task={task} />}
      {task.steps.length === 0 && !adding && (
        <>
          <Card>
            <p>{task.tellMe === false ? `${name}'s page will say "Done".` : `When it's done, ${name} gets to hear about it.`}</p>
          </Card>
          <div className="mt-auto flex flex-col gap-3">
            <Button look="main" disabled={working} onClick={markDone}><TickIcon />I&apos;ve done it</Button>
            <Button onClick={() => openTask("")}>Not yet</Button>
            <Button look="quiet" onClick={() => setAdding(true)}>Write a message</Button>
          </div>
        </>
      )}
      {task.askId && task.steps.length > 0 && (
        <Button look={state === "arranged" ? "main" : "second"} disabled={working} onClick={markDone}><TickIcon />It&apos;s done</Button>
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
