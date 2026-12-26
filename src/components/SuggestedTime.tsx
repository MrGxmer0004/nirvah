"use client";

import { useState } from "react";
import { dayAndTime } from "@/lib/indiaTime";
import { TimePicker } from "./TimePicker";
import { Button, Card } from "./ui";

export interface Suggestion { at: string; reason: string; now: number }

/** For a task the user added: a time to agree to, or to change. */
export function SuggestedTime({
  suggestion,
  dueSpoken,
  onPick,
}: {
  suggestion: Suggestion;
  dueSpoken: string | null;
  onPick: (at: string) => void;
}) {
  const [changing, setChanging] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl leading-tight font-bold">When will you do it?</h1>
      <Card className="flex flex-col gap-4">
        {dueSpoken && <p className="text-soft">They said: {dueSpoken}</p>}
        {changing ? (
          <TimePicker label="Pick a time" start={suggestion.at} now={suggestion.now} onPick={onPick} onCancel={() => setChanging(false)} />
        ) : (
          <>
            <div>
              <p className="text-2xl font-semibold">{dayAndTime(suggestion.at)}</p>
              <p className="text-soft">{suggestion.reason}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Button onClick={() => setChanging(true)}>Change</Button>
              <Button look="main" onClick={() => onPick(suggestion.at)}>OK</Button>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
