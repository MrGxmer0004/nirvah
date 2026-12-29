"use client";

import { useState } from "react";
import { useText } from "@/lib/language";
import { sendOneNow, setMood, stopReminders, turnOnReminders, type MoodChoice } from "@/lib/remind";
import type { SavedTask } from "@/lib/tasks";
import type { LineKey } from "@/lib/words/en";
import { BellIcon, Spinner } from "./icons";
import { Button, Card, Problem, fieldStyle } from "./ui";

const MOODS: Record<MoodChoice, LineKey> = {
  surprise: "moodSurprise", soft: "moodSoft", funny: "moodFunny", dramatic: "moodDramatic", proud: "moodProud",
};

/** Phone alerts for one task. Off until the user taps "Remind me". */
export function RemindMe({ task }: { task: SavedTask }) {
  const { t, known, soonTime } = useText();
  const [now] = useState(() => Date.now());
  const [working, setWorking] = useState<"on" | "now" | "stop" | null>(null);
  const [problem, setProblem] = useState("");
  const [sent, setSent] = useState("");
  const { remind, promisedAt } = task;
  const at = promisedAt && Date.parse(promisedAt) > now ? `: ${soonTime(promisedAt, now)}` : "";

  async function run(what: "on" | "now" | "stop", work: () => Promise<string>) {
    if (working) return;
    setWorking(what);
    setProblem("");
    setSent("");
    setProblem(known(await work()));
    setWorking(null);
  }

  const sendNow = async () => {
    const answer = await sendOneNow(task.id);
    if ("problem" in answer) return answer.problem;
    setSent(answer.left ? t("sentLeft", { count: answer.left }) : t("sentNoneLeft"));
    return "";
  };

  return (
    <Card className="flex flex-col gap-3">
      {remind ? (
        <>
          <div>
            <h2 className="flex gap-2 text-xl font-medium [&>svg]:mt-1"><BellIcon />{t("remindersOn")}</h2>
            <p className="text-soft">{t("remindersWhen")}</p>
          </div>
          <label className="flex flex-col gap-1">
            <span className="font-medium">{t("mood")}</span>
            <select
              className={`${fieldStyle} min-h-13`}
              value={remind.mood}
              disabled={working !== null}
              onChange={(event) => setMood(task.id, event.target.value as MoodChoice)}
            >
              {Object.entries(MOODS).map(([mood, label]) => <option key={mood} value={mood}>{t(label)}</option>)}
            </select>
          </label>
          <Button disabled={working !== null} onClick={() => run("now", sendNow)}>
            {working === "now" ? <><Spinner />{t("sending")}</> : t("sendMeOne")}
          </Button>
          {sent && <p role="status" className="text-center text-soft">{sent}</p>}
          <Button look="quiet" disabled={working !== null} onClick={() => run("stop", () => stopReminders(task.id))}>{t("stopReminders")}</Button>
        </>
      ) : (
        <>
          <Button disabled={working !== null} onClick={() => run("on", () => turnOnReminders(task))}>
            {working === "on" ? <><Spinner />{t("turningOn")}</> : <><BellIcon />{t("remindMe")}{at}</>}
          </Button>
          <p className="text-soft">
            {t("remindersPrivacy")}
          </p>
        </>
      )}
      {problem && <Problem>{problem}</Problem>}
    </Card>
  );
}
