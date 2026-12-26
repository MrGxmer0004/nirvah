"use client";

import { useState } from "react";
import { post, problemText } from "@/lib/api";
import { saveOwner, useOwner, type Owner } from "@/lib/ownerStore";
import { buildSmsLink } from "@/lib/sms";
import { Button, Card, Problem, buttonStyles, fieldStyle } from "./ui";

export function ShareLink() {
  const { askCode, ended } = useOwner();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState("");
  const [copied, setCopied] = useState(false);

  if (!open) return <Button className="w-full" onClick={() => setOpen(true)}>Share my ask link</Button>;

  async function make() {
    if (!name.trim() || working) return;
    setWorking(true);
    setProblem("");
    try {
      saveOwner(await post<Owner>("/api/owner", { name }));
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

  return (
    <Card aria-label="My ask link" className="flex flex-col gap-4">
      <h2 className="font-serif text-[1.75rem] leading-tight">Share my ask link</h2>
      {link ? (
        <>
          <p>Anyone with this link can ask you for something. They need no app.</p>
          <p className="rounded-box bg-page px-4 py-3 break-all select-all">{link}</p>
          <div className="grid grid-cols-[auto_1fr] gap-3">
            <Button onClick={copy}>{copied ? "Copied" : "Copy"}</Button>
            <a className={buttonStyles.second} href={buildSmsLink("", `Need something from me? Ask me here: ${link}`)}>
              Send by SMS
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
          <p>
            What people ask you through the link is kept on a server for 30 days, then deleted. Tasks you add yourself stay on
            this phone.
          </p>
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
            {working ? "Making your link…" : "OK, make my link"}
          </Button>
        </form>
      )}
      {problem && <Problem>{problem}</Problem>}
    </Card>
  );
}
