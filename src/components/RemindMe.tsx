"use client";

import { useState } from "react";
import { sendOneNow, setMood, stopReminders, turnOnReminders, type MoodChoice } from "@/lib/remind";
import type { SavedTask } from "@/lib/tasks";
import { BellIcon, Spinner } from "./icons";
import { Button, Card, Problem, fieldStyle } from "./ui";

const MOODS: Record<MoodChoice, string> = {
  surprise: "Surprise me", soft: "Soft", funny: "Funny", dramatic: "Dramatic", proud: "Proud",
};

/** Phone alerts for one task. Off until the user taps "Remind me". */
export function RemindMe({ task }: { task: SavedTask }) {
  const [working, setWorking] = useState<"on" | "now" | "stop" | null>(null);
  const [problem, setProblem] = useState("");
  const [sent, setSent] = useState("");
  const { remind } = task;

  async function run(what: "on" | "now" | "stop", work: () => Promise<string>) {
    if (working) return;
    setWorking(what);
    setProblem("");
    setSent("");
    setProblem(await work());
    setWorking(null);
  }

  const now = async () => {
    const answer = await sendOneNow(task.id);
    if ("problem" in answer) return answer.problem;
    setSent(`Sent. ${answer.left || "None"} left today.`);
    return "";
  };

  return (
    <Card className="flex flex-col gap-3">
      {remind ? (
        <>
          <div>
            <h2 className="flex gap-2 text-xl font-medium [&>svg]:mt-1"><BellIcon />Reminders are on</h2>
            <p className="text-soft">In the evening, and on the morning of the day you promised. After two, Nirvah stays quiet until something changes.</p>
          </div>
          <label className="flex flex-col gap-1">
            <span className="font-medium">Mood</span>
            <select
              className={`${fieldStyle} min-h-13`}
              value={remind.mood}
              disabled={working !== null}
              onChange={(event) => setMood(task.id, event.target.value as MoodChoice)}
            >
              {Object.entries(MOODS).map(([mood, label]) => <option key={mood} value={mood}>{label}</option>)}
            </select>
          </label>
          <Button disabled={working !== null} onClick={() => run("now", now)}>
            {working === "now" ? <><Spinner />Sending…</> : "Send me one now"}
          </Button>
          {sent && <p role="status" className="text-center text-soft">{sent}</p>}
          <Button look="quiet" disabled={working !== null} onClick={() => run("stop", () => stopReminders(task.id))}>Stop reminders</Button>
        </>
      ) : (
        <>
          <Button disabled={working !== null} onClick={() => run("on", () => turnOnReminders(task))}>
            {working === "on" ? <><Spinner />Turning them on…</> : <><BellIcon />Remind me</>}
          </Button>
          <p className="text-soft">
            Saves this phone&apos;s alert address, who asked, the task, its time and the mood on our server, until it&apos;s done or for 30 days.
          </p>
        </>
      )}
      {problem && <Problem>{problem}</Problem>}
    </Card>
  );
}
