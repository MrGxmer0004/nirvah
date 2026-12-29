"use client";

import { useState } from "react";
import type { AskLanguage } from "@/lib/asks";
import { useText } from "@/lib/language";
import { canShareFile, voiceNote } from "@/lib/voiceNote";
import { MessageLink } from "./MessageLink";
import { SentQuestion } from "./SentQuestion";
import { CopyIcon, ShareIcon } from "./icons";
import { Button, Problem, buttonStyles } from "./ui";

/** Sends the reply to the person who asked, from the user's own phone: as a voice note, or as the exact words. */
export function SendReply({
  name,
  text,
  audioBase64,
  ownVoice,
  language,
  isMain,
  toldLabel,
  working,
  onSent,
}: {
  name: string;
  text: string;
  audioBase64: string | null;
  /** The reply in an AI copy of the user's own voice, once they have made one. */
  ownVoice: string | null;
  /** What the person who asked reads. */
  language: AskLanguage;
  /** Sending is the next step. False while the voice still has to be made. */
  isMain: boolean;
  /** For telling them in another way. */
  toldLabel?: string;
  working: boolean;
  onSent: () => void;
}) {
  const { t } = useText();
  const { t: theirs } = useText(language);
  const [asking, setAsking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const [file] = useState(() => {
    const note = audioBase64 ? voiceNote(audioBase64) : null;
    return note && canShareFile(note) ? note : null;
  });
  const voice = failed ? null : file;
  const [ownFile] = useState(() => {
    const note = ownVoice ? voiceNote(ownVoice, true) : null;
    return note && canShareFile(note) ? note : null;
  });
  const own = failed ? null : ownFile;

  /** A copied voice never goes out without the words that say so. */
  async function share(note: File) {
    try {
      await navigator.share(note === ownFile ? { files: [note], text: theirs("ownVoiceNote") } : { files: [note] });
      setAsking(true);
    } catch (error) {
      // Closing the share sheet is not a problem.
      if (!(error instanceof DOMException && error.name === "AbortError")) setFailed(true);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setAsking(true);
    } catch {
      setCopied(false);
    }
  }

  if (asking) {
    return (
      <SentQuestion
        copied={copied}
        onYes={onSent}
        onNotYet={() => {
          setAsking(false);
          setCopied(false);
        }}
      />
    );
  }

  // No number is saved for the person who asked: the user picks them in the messages app, or in WhatsApp.
  const message = (look: string) => (
    <MessageLink className={look} text={text} label={t("sendAsMessage")} onClick={() => setAsking(true)} />
  );
  return (
    <div role="group" aria-label={t("sendItTo", { name })} className="flex flex-col gap-3">
      {failed && <Problem>{t("voiceNoteFailed")}</Problem>}
      {own && <Button look="main" onClick={() => share(own)}><ShareIcon />{t("ownVoiceSend")}</Button>}
      {voice && <Button look={own ? "second" : "main"} onClick={() => share(voice)}><ShareIcon />{t("sendVoiceNote")}</Button>}
      {isMain && !voice && message(buttonStyles.main)}
      <div className="flex flex-wrap gap-3">
        {(voice || !isMain) && message(`${buttonStyles.second} grow px-3!`)}
        <Button className="grow px-3!" onClick={copy}><CopyIcon />{t("copy")}</Button>
      </div>
      {toldLabel && <Button className="wrap-anywhere" disabled={working} onClick={onSent}>{toldLabel}</Button>}
    </div>
  );
}
