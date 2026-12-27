"use client";

import { useEffect, useRef, useState } from "react";
import { post, problemText } from "@/lib/api";
import { saveOwner, useOwner, type Owner } from "@/lib/ownerStore";
import { buildSmsLink } from "@/lib/sms";
import { CopyIcon, MessageIcon, ShareIcon, Spinner, TickIcon } from "./icons";
import { Button, Card, Problem, Tile, buttonStyles, fieldStyle } from "./ui";

const INVITE = "Need something from me? Ask me here:";

/** The user's own link. With `intro` it also says what the link is for. */
export function ShareLink({ intro, onMade }: { intro: boolean; onMade: () => void }) {
  const { askCode, ended } = useOwner();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState("");
  const [copied, setCopied] = useState(false);

  const card = useRef<HTMLDivElement>(null);
  // It opens low on the page, often half below the edge of a phone.
  useEffect(() => {
    if (open) card.current?.scrollIntoView();
  }, [open]);

  if (!open) {
    const button = <Button className="w-full" onClick={() => setOpen(true)}><ShareIcon />Share my ask link</Button>;
    if (!intro) return button;
    return (
      <section className="flex flex-col gap-4 rounded-box border border-line bg-accent-soft p-5">
        <div>
          <h2 className="font-serif text-[1.75rem] leading-tight">Or let them ask you directly</h2>
          <p className="mt-1">Send people your link. What they need shows up here.</p>
        </div>
        {button}
      </section>
    );
  }

  async function make() {
    if (!name.trim() || working) return;
    setWorking(true);
    setProblem("");
    try {
      const owner = await post<Owner>("/api/owner", { name });
      onMade();
      saveOwner(owner);
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setWorking(false);
    }
  }

  const link = askCode ? `${location.origin}/ask/${askCode}` : "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setProblem("Copying is not allowed here. Press and hold the link instead.");
    }
  }

  async function share() {
    setProblem("");
    try {
      await navigator.share({ text: INVITE, url: link });
    } catch (error) {
      // Closing the share sheet is not a problem.
      if (!(error instanceof DOMException && error.name === "AbortError")) setProblem("Sharing did not open. Copy the link instead.");
    }
  }

  const canShare = "share" in navigator;

  return (
    <div ref={card} className="scroll-mt-6">
      <Card aria-label="My ask link" className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <Tile><ShareIcon /></Tile>
          <h2 className="font-serif text-[1.75rem] leading-tight">Share my ask link</h2>
        </div>
        {link ? (
          <>
            <p>Anyone with this link can ask you for something. They need no app.</p>
            <p className="rounded-box bg-page px-4 py-3 break-all select-all">{link}</p>
            {canShare && <Button look="main" onClick={share}><ShareIcon />Share the link</Button>}
            <div className="flex flex-wrap gap-3">
              <Button className="grow px-3!" onClick={copy}>
                {copied ? <><TickIcon />Copied</> : <><CopyIcon />Copy</>}
              </Button>
              <a className={`${buttonStyles.second} grow px-3!`} href={buildSmsLink("", `${INVITE} ${link}`)}>
                <MessageIcon />Send by SMS
              </a>
            </div>
          </>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              make();
            }}
          >
            {ended && <p className="rounded-box bg-warn-soft px-4 py-3 text-warn">Your old link ended after 30 days without use.</p>}
            <label className="flex flex-col gap-1">
              <span className="font-medium">Your first name. They will see it.</span>
              <input
                className={fieldStyle}
                value={name}
                maxLength={40}
                autoComplete="given-name"
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <Button type="submit" look="main" disabled={working || !name.trim()}>
              {working ? <><Spinner />Making your link…</> : "OK, make my link"}
            </Button>
            <p className="leading-snug text-soft">
              What people ask you through the link is kept on a server for 30 days, then deleted. Tasks you add yourself stay on
              this phone, unless you turn on reminders for one.
            </p>
          </form>
        )}
        {problem && <Problem>{problem}</Problem>}
      </Card>
    </div>
  );
}
