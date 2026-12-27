"use client";

import { useState } from "react";
import { dayAndTime } from "@/lib/indiaTime";
import { TimePicker } from "./TimePicker";
import { CalendarIcon, TickIcon } from "./icons";
import { Button, Card, Screen, Tile, quoteStyle, titleStyle } from "./ui";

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
    <Screen
      buttons={!changing && (
        <>
          <Button look="main" onClick={() => onPick(suggestion.at)}><TickIcon />OK</Button>
          <Button onClick={() => setChanging(true)}>Change</Button>
        </>
      )}
    >
      <h1 className={titleStyle}>When will you do it?</h1>
      <Card className="flex flex-col gap-4">
        {dueSpoken && <p className="text-soft">They said: {dueSpoken}</p>}
        {changing ? (
          <TimePicker label="Pick a time" start={suggestion.at} now={suggestion.now} onPick={onPick} onCancel={() => setChanging(false)} />
        ) : (
          <div className="flex gap-4">
            <Tile><CalendarIcon /></Tile>
            <div className="min-w-0">
              <p className={quoteStyle}>{dayAndTime(suggestion.at)}</p>
              <p className="text-soft">{suggestion.reason}</p>
            </div>
          </div>
        )}
      </Card>
    </Screen>
  );
}
