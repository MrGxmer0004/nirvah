"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, get, post } from "@/lib/api";
import { GUIDE_MS, MAX_GUIDE_TASK, type GuideView } from "@/lib/guide";
import { useText } from "@/lib/language";
import { splitDate } from "@/lib/shownTask";
import { changeTask } from "@/lib/taskStore";
import { canFindOut, topicOf, type SavedTask, type TaskGuide } from "@/lib/tasks";
import { SearchIcon, Spinner } from "./icons";
import { Button, Card, Problem } from "./ui";

const ASK_EVERY_MS = 3_000;

/** Looks up on the web how a task is done, when the user asks for it. The answer stays with the task in this browser. */
export function FindOutHow({ task }: { task: SavedTask }) {
  const { t, language, problem: problemText, known } = useText();
  const { guide } = task;
  const allowed = canFindOut(task);
  const [ready, setReady] = useState(false);
  const [starting, setStarting] = useState(false);
  const pressed = useRef(false); // two quick taps come before the button is drawn as off
  const [problem, setProblem] = useState("");
  const looking = guide && !guide.answer ? guide : null;
  const id = looking?.id;
  const startedAt = looking?.startedAt;

  useEffect(() => {
    if (!allowed) return;
    let left = false;
    // Without an answer the button stays away.
    get<{ ready: boolean }>("/api/guide").then((answer) => { if (!left) setReady(answer.ready); }, () => {});
    return () => { left = true; };
  }, [allowed]);

  useEffect(() => {
    if (!id || !startedAt) return;
    let timer: ReturnType<typeof setTimeout>;
    let left = false;
    const save = (next?: TaskGuide) => changeTask(task.id, (current) => (current.guide?.id === id ? { ...current, guide: next } : current));
    async function look() {
      let gone = false;
      const view = await get<GuideView>(`/api/guide/${id}`).catch((error: unknown) => {
        gone = error instanceof ApiError && error.status === 404;
        return null; // no connection for a moment: the next one may work
      });
      if (left) return;
      if (view?.status === "ready") return save({ id: id!, startedAt: startedAt!, answer: view.answer });
      if (gone || view?.status === "failed" || Date.now() - startedAt! > GUIDE_MS + 2 * ASK_EVERY_MS) {
        setProblem(t("howFailed"));
        return save(undefined);
      }
      timer = setTimeout(look, ASK_EVERY_MS);
    }
    timer = setTimeout(look, 0);
    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, [id, startedAt, task.id, t]);

  async function find() {
    if (pressed.current) return;
    pressed.current = true;
    setStarting(true);
    setProblem("");
    try {
      const topic = topicOf(task);
      const names = [task.understood.askedBy?.name ?? "", ...task.steps.map(({ to }) => to)];
      const started = await post<{ id: string }>("/api/guide", { task: (splitDate(topic)?.what ?? topic).slice(0, MAX_GUIDE_TASK), names, language });
      changeTask(task.id, (current) => ({ ...current, guide: { id: started.id, startedAt: Date.now() } }));
    } catch (error) {
      setProblem(error instanceof ApiError && error.message ? known(error.message) : problemText(error));
    } finally {
      pressed.current = false;
      setStarting(false);
    }
  }

  if (guide?.answer) return <Answer answer={guide.answer} />;
  if (!looking && (!allowed || !ready)) return null;

  return (
    <Card className="flex flex-col gap-3">
      {looking || starting ? (
        <p role="status" className="flex gap-2 [&>svg]:mt-0.5"><Spinner /><span>{t("howLooking")}</span></p>
      ) : (
        <>
          <Button onClick={find}><SearchIcon />{t("findHow")}</Button>
          <p className="text-soft">{t("howHint")}</p>
        </>
      )}
      {problem && <Problem>{problem}</Problem>}
    </Card>
  );
}

function Answer({ answer: { sure, steps, papers, where, sources } }: { answer: NonNullable<TaskGuide["answer"]> }) {
  const { t } = useText();
  return (
    <Card className="flex flex-col gap-4 wrap-anywhere">
      <h2 className="font-serif text-[1.75rem] leading-tight">{t("howTitle")}</h2>
      {!sure && <p className="rounded-box bg-warn-soft px-4 py-3 text-warn">{t("howUnsure")}</p>}
      <ol className="flex list-decimal flex-col gap-2 pl-6 marker:font-medium marker:text-accent">
        {steps.map((step, i) => <li key={i} className="pl-1">{step}</li>)}
      </ol>
      {papers.length > 0 && (
        <div>
          <h3 className="font-medium">{t("howPapers")}</h3>
          <ul className="flex list-disc flex-col gap-1 pl-6 marker:text-accent">{papers.map((paper, i) => <li key={i} className="pl-1">{paper}</li>)}</ul>
        </div>
      )}
      {where && (
        <div>
          <h3 className="font-medium">{t("howWhere")}</h3>
          <p>{where}</p>
        </div>
      )}
      {sources.length > 0 && (
        <div>
          <h3 className="font-medium">{t("howSources")}</h3>
          <ul className="flex flex-col">
            {sources.map(({ title, link, site }) => (
              <li key={link}>
                <a className="flex min-h-12 flex-col justify-center py-1" href={link} target="_blank" rel="noopener noreferrer">
                  <span className="text-accent underline underline-offset-4">{title}</span>
                  <span className="text-soft">{site}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-soft">{t("howCheck")}</p>
    </Card>
  );
}
