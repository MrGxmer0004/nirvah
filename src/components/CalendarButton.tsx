"use client";

import { useState } from "react";
import { useText } from "@/lib/language";
import { calendarFile, googleCalendarLink } from "@/lib/reminders";
import { useAndroid, useLaptop } from "@/lib/useLaptop";
import { Button, buttonStyles } from "./ui";

/**
 * The file is made on the device, so nothing about the task is sent anywhere.
 * Android hides that file among the downloads and many laptops can't open it, so there it is Google Calendar with
 * everything filled in. Google gets the task only when that is tapped.
 */
export function CalendarButton({ name, summary, promisedAt }: { name: string; summary: string; promisedAt: string }) {
  const { t } = useText();
  const [saved, setSaved] = useState(false);
  const laptop = useLaptop();
  const android = useAndroid();
  const google = googleCalendarLink({ name, summary, promisedAt });

  function save() {
    const link = document.createElement("a");
    // Never taken back: some phones ask first, and read the file only after that. It goes when the page closes.
    link.href = URL.createObjectURL(new Blob([calendarFile({ name, summary, promisedAt })], { type: "text/calendar;charset=utf-8" }));
    link.download = "nirvah.ics";
    link.click();
    setSaved(true);
  }

  if (android) {
    return <a className={`${buttonStyles.second} px-3!`} href={google} target="_blank" rel="noopener noreferrer">{t("addToCalendar")}</a>;
  }
  return (
    <>
      {laptop && (
        <a className={`${buttonStyles.second} px-3!`} href={google} target="_blank" rel="noopener noreferrer">
          Google Calendar
        </a>
      )}
      <Button className={laptop ? "col-span-2 px-3!" : "px-3!"} onClick={save}>{t(laptop ? "calendarFile" : "addToCalendar")}</Button>
      {saved && <p role="status" className="col-span-2 text-soft">{t("openCalendarFile")}</p>}
    </>
  );
}
