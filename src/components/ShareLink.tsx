"use client";

import { useEffect, useRef, useState } from "react";
import { post } from "@/lib/api";
import { useText } from "@/lib/language";
import { saveOwner, useOwner, type Owner } from "@/lib/ownerStore";
import { CopyIcon, ShareIcon, Spinner, TickIcon } from "./icons";
import { MessageLink } from "./MessageLink";
import { Button, Card, Problem, Tile, buttonStyles, fieldStyle } from "./ui";

/** The user's own link. With `intro` it also says what the link is for. */
export function ShareLink({ intro, open, onOpen: setOpen, onMade }: { intro: boolean; open: boolean; onOpen: (open: boolean) => void; onMade: () => void }) {
  const { t, problem: problemText } = useText();
  const { askCode, ended } = useOwner();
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
    const button = <Button className="w-full" onClick={() => setOpen(true)}><ShareIcon />{t("shareMyLink")}</Button>;
    if (!intro) return button;
    return (
      <section className="flex flex-col gap-4 rounded-box border border-line bg-accent-soft p-5">
        <div>
          <h2 className="font-serif text-[1.75rem] leading-tight">{t("orLetThem")}</h2>
          <p className="mt-1">{t("sendLinkHint")}</p>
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
      setProblem(t("copyBlocked"));
    }
  }

  async function share() {
    setProblem("");
    try {
      await navigator.share({ text: t("invite"), url: link });
    } catch (error) {
      // Closing the share sheet is not a problem.
      if (!(error instanceof DOMException && error.name === "AbortError")) setProblem(t("shareBlocked"));
    }
  }

  const canShare = "share" in navigator;

  return (
    <div ref={card} className="scroll-mt-6" onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}>
      <Card aria-label={t("shareMyLink")} className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <Tile><ShareIcon /></Tile>
          <h2 className="font-serif text-[1.75rem] leading-tight">{t("shareMyLink")}</h2>
        </div>
        {link ? (
          <>
            <p>{t("anyoneCanAsk")}</p>
            <p className="rounded-box bg-page px-4 py-3 break-all select-all">{link}</p>
            {canShare && <Button look="main" onClick={share}><ShareIcon />{t("shareLink")}</Button>}
            <div className="flex flex-wrap gap-3">
              <Button className="grow px-3!" onClick={copy}>
                {copied ? <><TickIcon />{t("copied")}</> : <><CopyIcon />{t("copy")}</>}
              </Button>
              <MessageLink className={`${buttonStyles.second} grow px-3!`} text={`${t("invite")} ${link}`} label={t("sendBySms")} />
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
            {ended && <p className="rounded-box bg-warn-soft px-4 py-3 text-warn">{t("oldLinkEnded")}</p>}
            <label className="flex flex-col gap-1">
              <span className="font-medium">{t("yourFirstName")}</span>
              <input
                className={fieldStyle}
                value={name}
                maxLength={40}
                autoComplete="given-name"
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <Button type="submit" look="main" disabled={working || !name.trim()}>
              {working ? <><Spinner />{t("makingLink")}</> : t("makeLink")}
            </Button>
            <p className="leading-snug text-soft">
              {t("linkPrivacy")}
            </p>
          </form>
        )}
        {problem && <Problem>{problem}</Problem>}
      </Card>
    </div>
  );
}
