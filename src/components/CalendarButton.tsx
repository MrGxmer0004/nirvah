"use client";

import { useState } from "react";
import { useText } from "@/lib/language";
import { calendarFile, googleCalendarLink } from "@/lib/reminders";
import { useLaptop } from "@/lib/useLaptop";
import { Button, buttonStyles } from "./ui";

/**
 * The file is made on the device, so nothing about the task is sent anywhere.
 * Many laptops have no calendar app to open it, so there Google Calendar comes first. It gets the task only when tapped.
 */
export function CalendarButton({ name, summary, promisedAt }: { name: string; summary: string; promisedAt: string }) {
  const { t } = useText();
  const [saved, setSaved] = useState(false);
  const laptop = useLaptop();

  function save() {
    const link = document.createElement("a");
    // Never taken back: some phones ask first, and read the file only after that. It goes when the page closes.
    link.href = URL.createObjectURL(new Blob([calendarFile({ name, summary, promisedAt })], { type: "text/calendar;charset=utf-8" }));
    link.download = "nirvah.ics";
    link.click();
    setSaved(true);
  }

  return (
    <>
      {laptop && (
        <a className={`${buttonStyles.second} px-3!`} href={googleCalendarLink({ name, summary, promisedAt })} target="_blank" rel="noopener noreferrer">
          Google Calendar
        </a>
      )}
      <Button className={laptop ? "col-span-2 px-3!" : "px-3!"} onClick={save}>{t(laptop ? "calendarFile" : "addToCalendar")}</Button>
      {saved && <p role="status" className="col-span-2 text-soft">{t("openCalendarFile")}</p>}
    </>
  );
}
