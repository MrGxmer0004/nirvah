"use client";

import { useState } from "react";
import { buildSmsLink } from "@/lib/sms";
import type { SavedStep, StepAction } from "@/lib/tasks";
import { SentQuestion } from "./SentQuestion";
import { CopyIcon, MessageIcon, TickIcon } from "./icons";
import { Button, Card, Tile, buttonStyles, fieldStyle } from "./ui";

export function MessageCard({ step, tells = false, onAction }: {
  step: SavedStep;
  /** The message only tells or reminds them, so no answer is needed. */
  tells?: boolean;
  onAction: (action: StepAction) => void;
}) {
  const [editing, setEditing] = useState(false);
  // True after Send or Copy, while we wait to hear whether the user really sent it.
  const [asking, setAsking] = useState(false);
  const [copied, setCopied] = useState(false);

  if (editing) {
    return (
      <EditMessage
        step={step}
        onCancel={() => setEditing(false)}
        onSave={(to, phone, text) => {
          onAction({ type: "edit", to, phone, text });
          setEditing(false);
          setAsking(false);
        }}
      />
    );
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(step.text);
      setCopied(true);
      setAsking(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Card aria-label={`Message to ${step.to}`} className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Tile><MessageIcon /></Tile>
        <div className="min-w-0">
          <h2 className="font-serif text-[1.75rem] leading-tight break-words">To {step.to}</h2>
          {step.phone && <p className="text-soft">{step.phone}</p>}
        </div>
      </div>
      <p className="whitespace-pre-wrap" lang="hi-Latn">{step.text}</p>

      {step.state === "draft" && (
        <div className="grid grid-cols-2 gap-3">
          <Button onClick={() => setEditing(true)}>Edit</Button>
          <Button look="main" className="px-3!" onClick={() => onAction({ type: "approve" })}><TickIcon />Approve</Button>
        </div>
      )}

      {step.state === "approved" && !asking && (
        <>
          <p className="text-good">Approved. It goes out only when you press send.</p>
          <a className={buttonStyles.main} href={buildSmsLink(step.phone, step.text)} onClick={() => setAsking(true)}>
            <MessageIcon />Send
          </a>
          <div className="grid grid-cols-2 gap-3">
            <Button onClick={() => setEditing(true)}>Edit</Button>
            <Button onClick={copy}><CopyIcon />Copy</Button>
          </div>
        </>
      )}

      {step.state === "approved" && asking && (
        <SentQuestion
          copied={copied}
          onYes={() => onAction({ type: "sent" })}
          onNotYet={() => {
            setAsking(false);
            setCopied(false);
          }}
        />
      )}

      {step.state === "sent" && tells && (
        <p className="flex gap-2 rounded-box bg-good-soft px-4 py-3 text-good [&>svg]:mt-0.5"><TickIcon />Sent to {step.to}.</p>
      )}

      {step.state === "sent" && !tells && (
        <>
          <p className="rounded-box bg-warn-soft px-4 py-3 text-warn">Asked {step.to}. Not confirmed yet.</p>
          <div className="grid grid-cols-2 gap-3">
            <Button onClick={() => onAction({ type: "cannot" })}>They can&apos;t</Button>
            <Button look="main" onClick={() => onAction({ type: "said_yes" })}>They said yes</Button>
          </div>
        </>
      )}

      {step.state === "confirmed" && (
        <p className="flex gap-2 rounded-box bg-good-soft px-4 py-3 text-good [&>svg]:mt-0.5"><TickIcon />{step.to} said yes.</p>
      )}

      {step.state === "declined" && (
        <>
          <p className="rounded-box bg-warn-soft px-4 py-3 text-warn">{step.to} can&apos;t do it.</p>
          <Button look="main" onClick={() => setEditing(true)}>Ask someone else</Button>
        </>
      )}
    </Card>
  );
}

export function EditMessage({
  step,
  title,
  onSave,
  onCancel,
}: {
  step: Pick<SavedStep, "to" | "phone" | "text" | "state">;
  title?: string;
  onSave: (to: string, phone: string, text: string) => void;
  onCancel: () => void;
}) {
  const declined = step.state === "declined";
  const [to, setTo] = useState(declined ? "" : step.to);
  const [phone, setPhone] = useState(declined ? "" : step.phone);
  const [text, setText] = useState(step.text);
  const ready = to.trim() && text.trim();

  return (
    <Card>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) onSave(to.trim(), phone.trim(), text.trim());
        }}
      >
        <h2 className="font-serif text-[1.75rem] leading-tight">{title ?? (declined ? "Ask someone else" : "Edit the message")}</h2>
        <label className="flex flex-col gap-1">
          <span className="text-soft">To</span>
          <input className={fieldStyle} value={to} onChange={(event) => setTo(event.target.value)} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-soft">Phone number, if you have it</span>
          <input
            className={fieldStyle}
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-soft">Message</span>
          <textarea
            className={`${fieldStyle} min-h-36 resize-none`}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="submit" look="main" disabled={!ready}>Save</Button>
        </div>
      </form>
    </Card>
  );
}
