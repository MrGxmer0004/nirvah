"use client";

import { useState } from "react";
import { post, problemText } from "@/lib/api";
import { LANGUAGE_NAMES, type AskLanguage } from "@/lib/asks";
import { savedNames } from "@/lib/names";
import { confirmedFacts, replyForPage, type SavedTask } from "@/lib/tasks";
import { Spinner } from "./icons";
import { ReplyCard } from "./ReplyCard";
import { SendReply } from "./SendReply";
import { Button, Problem, fieldStyle, quoteStyle, titleStyle } from "./ui";

interface Reply { text: string; spoken: string; original: string; translated: boolean; audioBase64: string | null }

// Replies made since the page opened. Playing or switching back never calls the API again.
// The id is new for each one, so that an old recording is never played or sent.
const made = new Map<string, Reply & { id: string }>();

const LANGUAGES = Object.keys(LANGUAGE_NAMES) as AskLanguage[];

export function TellScreen({
  task,
  onChange,
  telling,
  onTold,
}: {
  task: SavedTask;
  onChange: (change: Partial<SavedTask>) => void;
  telling: boolean;
  onTold: () => void;
}) {
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState("");
  const asker = task.understood.askedBy;
  if (!asker) return null;
  const key = `${task.id}:${task.language}`;
  const reply = made.get(key);
  const replyText = reply?.text ?? task.replyText;

  const onPage = replyForPage(task);

  /** Everyone the reply names. In a script other than English letters, only the one who asked is offered. */
  const people = [asker.name, ...new Set(task.steps.map(({ to }) => to))].filter((name, i) => i === 0 || (name !== asker.name && reply?.text.includes(name)));

  async function make(newName = false) {
    if (working || !asker) return;
    setWorking(true);
    setProblem("");
    try {
      const answer = await post<Reply>("/api/reply", {
        askedBy: asker,
        confirmedFacts: confirmedFacts(task),
        language: task.language,
        names: savedNames([asker.name, ...task.steps.map(({ to }) => to)]),
      });
      // Replies in other languages were made with the old name.
      if (newName) made.clear();
      made.set(key, { ...answer, id: crypto.randomUUID() });
      onChange({ replyText: answer.text, replySpoken: answer.spoken });
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="fade-in flex flex-col gap-4">
      <h1 className={titleStyle}>Tell {asker.name}</h1>
      {/* Someone who sent an ask has already chosen their language. */}
      {!task.askId && (
        <label className="flex flex-col gap-1">
          <span className="text-soft">{asker.name} hears it in</span>
          <select
            className={`${fieldStyle} min-h-13`}
            value={task.language}
            disabled={working}
            onChange={(event) => {
              const language = event.target.value as AskLanguage;
              setProblem("");
              const before = made.get(`${task.id}:${language}`);
              onChange({ language, replyText: before?.text ?? null, replySpoken: before?.spoken ?? null });
            }}
          >
            {LANGUAGES.map((code) => <option key={code} value={code}>{LANGUAGE_NAMES[code]}</option>)}
          </select>
        </label>
      )}
      {problem && <Problem>{problem}</Problem>}
      {reply ? (
        <>
          {!reply.translated && (
            <p role="status" className="text-soft">This one stayed in English, because the translation did not pass our check.</p>
          )}
          <ReplyCard
            key={reply.id}
            name={asker.name}
            text={reply.text}
            audioBase64={reply.audioBase64}
            people={people}
            working={working}
            onNameSaved={() => make(true)}
          />
          {task.askId && onPage && onPage !== reply.text && <p className="text-soft">On {asker.name}&apos;s page: <span lang="hi">{onPage}</span></p>}
          {reply.original !== reply.text && <p className="text-soft">In English: {reply.original}</p>}
        </>
      ) : (
        <>
          {task.replyText && <p className={quoteStyle}>{task.replyText}</p>}
          <Button look="main" onClick={() => make()} disabled={working}>
            {working ? <><Spinner />Making the voice reply…</> : "Make the voice reply"}
          </Button>
        </>
      )}
      {replyText && (
        <SendReply
          key={reply?.id ?? replyText}
          name={asker.name}
          text={replyText}
          audioBase64={reply?.audioBase64 ?? null}
          isMain={reply !== undefined}
          toldLabel={reply && (telling ? "Saving…" : task.askId ? `Show it on ${asker.name}'s page` : "Told them")}
          working={telling}
          onSent={onTold}
        />
      )}
    </div>
  );
}
