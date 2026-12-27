"use client";

import { useState } from "react";
import { dayAndTime } from "@/lib/indiaTime";
import { TimePicker } from "./TimePicker";
import { CalendarIcon, TickIcon } from "./icons";
import { Button, Card, Problem, Screen, Tile, quoteStyle, titleStyle } from "./ui";

/** at is null when the time they said is over. Then the reason says so, and the user picks a new one. */
export interface Suggestion { at: string | null; reason: string; now: number }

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
  const { at, reason, now } = suggestion;
  return (
    <Screen
      buttons={at && !changing && (
        <>
          <Button look="main" onClick={() => onPick(at)}><TickIcon />OK</Button>
          <Button onClick={() => setChanging(true)}>Change</Button>
        </>
      )}
    >
      <h1 className={titleStyle}>When will you do it?</h1>
      <Card className="flex flex-col gap-4">
        {dueSpoken && <p className="text-soft">They said: {dueSpoken}</p>}
        {!at && <Problem>{reason}</Problem>}
        {!at || changing ? (
          <TimePicker label="Pick a time" start={at} now={now} onPick={onPick} onCancel={at ? () => setChanging(false) : undefined} />
        ) : (
          <div className="flex gap-4">
            <Tile><CalendarIcon /></Tile>
            <div className="min-w-0">
              <p className={quoteStyle}>{dayAndTime(at)}</p>
              <p className="text-soft">{reason}</p>
            </div>
          </div>
        )}
      </Card>
    </Screen>
  );
}
