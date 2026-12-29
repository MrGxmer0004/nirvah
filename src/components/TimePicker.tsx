"use client";

import { useState } from "react";
import { fromIndia, inDays, toIndia } from "@/lib/indiaTime";
import { useText } from "@/lib/language";
import { Button, Problem, fieldStyle } from "./ui";

/** Picks a day and time that is still to come. */
export function TimePicker({
  label,
  start,
  now,
  working = false,
  onPick,
  onCancel,
}: {
  label: string;
  start: string | null;
  now: number;
  working?: boolean;
  onPick: (at: string) => void;
  /** Without it there is nothing to go back to. */
  onCancel?: () => void;
}) {
  const { t } = useText();
  const [local, setLocal] = useState(
    start && new Date(start).getTime() > now ? toIndia(start) : `${inDays(1, now)}T18:00`,
  );
  const [problem, setProblem] = useState("");

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const at = fromIndia(local);
        if (!at) setProblem(t("pickDayAndTime"));
        else if (new Date(at).getTime() <= Date.now()) setProblem(t("pickLater"));
        else onPick(at);
      }}
    >
      <label className="flex flex-col gap-1">
        <span className="font-medium">{label}</span>
        <input
          type="datetime-local"
          className={`${fieldStyle} min-h-12 min-w-0 appearance-none`}
          value={local}
          min={toIndia(now)}
          disabled={working}
          onChange={(event) => {
            setLocal(event.target.value);
            setProblem("");
          }}
        />
      </label>
      {problem && <Problem>{problem}</Problem>}
      <div className="grid auto-cols-fr grid-flow-col gap-3">
        {onCancel && <Button onClick={onCancel} disabled={working}>{t("back")}</Button>}
        <Button type="submit" look="main" disabled={working}>{t(working ? "saving" : "save")}</Button>
      </div>
    </form>
  );
}
