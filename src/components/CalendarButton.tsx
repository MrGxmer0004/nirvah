"use client";

import { useState } from "react";
import { calendarFile } from "@/lib/reminders";
import { Button } from "./ui";

/** Made on the phone, so nothing about the task is sent anywhere. */
export function CalendarButton({ name, summary, promisedAt }: { name: string; summary: string; promisedAt: string }) {
  const [saved, setSaved] = useState(false);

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
      <Button className="px-3!" onClick={save}>Add to calendar</Button>
      {saved && <p role="status" className="col-span-2 text-soft">Open the file you just got, and your calendar adds it.</p>}
    </>
  );
}
