"use client";

import { useState } from "react";
import { useText } from "@/lib/language";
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
  const { t, time, reason: reasonText } = useText();
  const [changing, setChanging] = useState(false);
  const { at, reason, now } = suggestion;
  return (
    <Screen
      buttons={at && !changing && (
        <>
          <Button look="main" onClick={() => onPick(at)}><TickIcon />{t("ok")}</Button>
          <Button onClick={() => setChanging(true)}>{t("change")}</Button>
        </>
      )}
    >
      <h1 className={titleStyle}>{t("whenWillYou")}</h1>
      <Card className="flex flex-col gap-4">
        {dueSpoken && <p className="text-soft">{t("theySaid", { words: dueSpoken })}</p>}
        {!at && <Problem>{reasonText(reason)}</Problem>}
        {!at || changing ? (
          <TimePicker label={t("pickTime")} start={at} now={now} onPick={onPick} onCancel={at ? () => setChanging(false) : undefined} />
        ) : (
          <div className="flex gap-4">
            <Tile><CalendarIcon /></Tile>
            <div className="min-w-0">
              <p className={quoteStyle}>{time(at)}</p>
              <p className="text-soft">{reasonText(reason)}</p>
            </div>
          </div>
        )}
      </Card>
    </Screen>
  );
}
