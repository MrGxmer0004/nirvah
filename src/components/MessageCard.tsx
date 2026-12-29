"use client";

import { useState } from "react";
import { tryHelpLink } from "@/lib/helpClient";
import { useText } from "@/lib/language";
import { findMyName, saveMyName, useNeedsName } from "@/lib/myName";
import { addWords } from "@/lib/recording";
import { textToSend, type SavedStep, type StepAction } from "@/lib/tasks";
import { MessageLink } from "./MessageLink";
import { SentQuestion } from "./SentQuestion";
import { TapToSpeak } from "./TapToSpeak";
import { CopyIcon, MessageIcon, Spinner, TickIcon } from "./icons";
import { Button, Card, Problem, Tile, buttonStyles, fieldStyle, quoteStyle } from "./ui";

const MAX_SPOKEN = 1000;

export function MessageCard({ step, tells = false, linked = false, onAction }: {
  step: SavedStep;
  /** The message only tells or reminds them, so no answer is needed. */
  tells?: boolean;
  /** The message goes out with a link they can answer. */
  linked?: boolean;
  onAction: (action: StepAction) => void;
}) {
  const { t } = useText();
  const [editing, setEditing] = useState(false);
  // True after Send or Copy, while we wait to hear whether the user really sent it.
  const [asking, setAsking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [linking, setLinking] = useState(false);
  const [name, setName] = useState("");
  const needsName = useNeedsName() && linked && !step.help;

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

  /** Makes the link after the tap, never before. Without one, the message goes out as it is. */
  async function withLink(): Promise<string> {
    if (step.help || !linked) return textToSend(step);
    setLinking(true);
    if (name.trim()) saveMyName(name);
    const help = (await tryHelpLink(await findMyName(), step.text)) ?? undefined;
    if (help) onAction({ type: "linked", help });
    setLinking(false);
    return textToSend({ ...step, help });
  }

  async function copy() {
    if (linking) return;
    const text = withLink();
    try {
      try {
        // Given as a promise, because Safari only lets a page copy straight after the tap.
        await navigator.clipboard.write([new ClipboardItem({ "text/plain": text.then((ready) => new Blob([ready], { type: "text/plain" })) })]);
      } catch {
        await navigator.clipboard.writeText(await text);
      }
      setCopied(true);
      setAsking(true);
    } catch {
      setCopied(false);
    }
  }

  const note = step.help?.note && (
    <blockquote aria-label={t("whatTheyWrote", { name: step.to })} className={`${quoteStyle} whitespace-pre-wrap`}>{step.help.note}</blockquote>
  );

  return (
    <Card aria-label={t("messageTo", { name: step.to })} className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Tile><MessageIcon /></Tile>
        <div className="min-w-0">
          <h2 className="font-serif text-[1.75rem] leading-tight break-words">{t("toName", { name: step.to })}</h2>
          {step.phone && <p className="text-soft">{step.phone}</p>}
        </div>
      </div>
      <p className="whitespace-pre-wrap" lang="hi-Latn">{step.text}</p>

      {step.state === "draft" && (
        <div className="grid grid-cols-2 gap-3">
          <Button onClick={() => setEditing(true)}>{t("edit")}</Button>
          <Button look="main" className="px-3!" onClick={() => onAction({ type: "approve" })}><TickIcon />{t("approve")}</Button>
        </div>
      )}

      {step.state === "approved" && !asking && (
        <>
          <p className="text-good">{t("approved")}</p>
          {linked && (
            <p className="text-soft">
              {t("linkNote", { name: step.to })}
            </p>
          )}
          {needsName && (
            <label className="flex flex-col gap-1">
              <span>{t("nameForLink")}</span>
              <input className={fieldStyle} autoComplete="given-name" maxLength={40} value={name} onChange={(event) => setName(event.target.value)} />
              <span className="text-soft">{t("noLink")}</span>
            </label>
          )}
          {linking ? (
            <Button look="main" disabled><Spinner />{t("addingLink")}</Button>
          ) : (
            <MessageLink
              className={buttonStyles.main}
              phone={step.phone}
              text={textToSend(step)}
              label={t("send")}
              prepare={linked && !step.help ? withLink : undefined}
              onClick={() => setAsking(true)}
            />
          )}
          <div className="grid grid-cols-2 gap-3">
            <Button disabled={linking} onClick={() => setEditing(true)}>{t("edit")}</Button>
            <Button disabled={linking} onClick={copy}><CopyIcon />{t("copy")}</Button>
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
        <p className="flex gap-2 rounded-box bg-good-soft px-4 py-3 text-good [&>svg]:mt-0.5"><TickIcon />{t("sentTo", { name: step.to })}</p>
      )}

      {step.state === "sent" && !tells && (
        <>
          <p className="rounded-box bg-warn-soft px-4 py-3 text-warn">{t("askedName", { name: step.to })}</p>
          {step.help && <p className="text-soft">{t("whenAnswers", { name: step.to })}</p>}
          <div className="grid grid-cols-2 gap-3">
            <Button onClick={() => onAction({ type: "cannot" })}>{t("theyCannot")}</Button>
            <Button look="main" onClick={() => onAction({ type: "said_yes" })}>{t("theySaidYes")}</Button>
          </div>
        </>
      )}

      {step.state === "confirmed" && (
        <p className="flex gap-2 rounded-box bg-good-soft px-4 py-3 text-good [&>svg]:mt-0.5"><TickIcon />{t("saidYes", { name: step.to })}</p>
      )}
      {step.state === "confirmed" && note}

      {step.state === "declined" && (
        <>
          <p className="rounded-box bg-warn-soft px-4 py-3 text-warn">{t("cannotDoIt", { name: step.to })}</p>
          {note}
          <Button look="main" onClick={() => setEditing(true)}>{t("askSomeoneElse")}</Button>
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
  const { t, language } = useText();
  const declined = step.state === "declined";
  const [to, setTo] = useState(declined ? "" : step.to);
  const [phone, setPhone] = useState(declined ? "" : step.phone);
  const [text, setText] = useState(step.text);
  const [speaking, setSpeaking] = useState(false);
  const [problem, setProblem] = useState("");
  const ready = to.trim() && text.trim() && !speaking;

  return (
    <Card>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) onSave(to.trim(), phone.trim(), text.trim());
        }}
      >
        <h2 className="font-serif text-[1.75rem] leading-tight">{title ?? t(declined ? "askSomeoneElse" : "editMessage")}</h2>
        <label className="flex flex-col gap-1">
          <span className="text-soft">{t("toWhom")}</span>
          <input className={fieldStyle} value={to} onChange={(event) => setTo(event.target.value)} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-soft">{t("phoneIfAny")}</span>
          <input
            className={fieldStyle}
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-soft">{t("message")}</span>
          <textarea
            className={`${fieldStyle} min-h-36 resize-none`}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <TapToSpeak
          kind="message"
          language={language}
          disabled={false}
          onBusy={setSpeaking}
          onProblem={setProblem}
          onText={(spoken) => setText((typed) => addWords(typed, spoken, Math.max(typed.length, MAX_SPOKEN)))}
        />
        {problem && <Problem>{problem}</Problem>}
        <div className="grid grid-cols-2 gap-3">
          <Button onClick={onCancel}>{t("cancel")}</Button>
          <Button type="submit" look="main" disabled={!ready}>{t("save")}</Button>
        </div>
      </form>
    </Card>
  );
}
