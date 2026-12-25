"use client";

import { useState } from "react";
import { buildSmsLink } from "@/lib/sms";
import { SentQuestion } from "./SentQuestion";
import { Button, buttonStyles } from "./ui";

/** Sends the person who asked the exact words of the reply, from the user's own phone. */
export function SendReply({ name, text, onSent }: { name: string; text: string; onSent: () => void }) {
  const [asking, setAsking] = useState(false);
  const [copied, setCopied] = useState(false);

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

  return (
    <div role="group" aria-label={`Message to ${name}`} className="grid grid-cols-[2fr_1fr] gap-3">
      {/* No number is saved for the person who asked: the user picks them in the messages app. */}
      <a className={buttonStyles.second} href={buildSmsLink("", text)} onClick={() => setAsking(true)}>
        Send as a message
      </a>
      <Button onClick={copy}>Copy</Button>
    </div>
  );
}
