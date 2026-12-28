"use client";

import { useEffect } from "react";
import { readHelp } from "./helpClient";
import { changeTask } from "./taskStore";
import { updateStep, type SavedTask } from "./tasks";

const EVERY_MS = 30_000;

/** Reads what helpers answered through their links: when the task opens, on coming back, and every 30 seconds in view. */
export function useHelpAnswers(task: SavedTask) {
  const { id } = task;
  // A finished task needs no more answers. Text, so that the effect restarts only when the links change.
  const links = task.closedAt || task.doneByUser ? "" : task.steps
    .flatMap(({ id: stepId, state, help }) => (help && state !== "draft" ? [`${stepId} ${help.helpCode} ${help.helpKey}`] : []))
    .join("\n");

  useEffect(() => {
    if (!links) return;
    let stopped = false;
    async function check() {
      if (document.visibilityState !== "visible") return;
      await Promise.all(links.split("\n").map(async (line) => {
        const [stepId, helpCode, helpKey] = line.split(" ");
        // Without internet, the next check tries again.
        const result = await readHelp(helpCode, helpKey).catch(() => null);
        const answer = result?.answer;
        if (stopped || !result || !answer) return;
        changeTask(id, (current) => updateStep(current, stepId, { type: "helper_answered", answer, note: result.note }));
      }));
    }
    void check();
    const timer = setInterval(check, EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [id, links]);
}
