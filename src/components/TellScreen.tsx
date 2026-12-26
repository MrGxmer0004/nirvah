"use client";

import { useState } from "react";
import { post, problemText } from "@/lib/api";
import { LANGUAGE_NAMES, type AskLanguage } from "@/lib/asks";
import { confirmedFacts, type SavedTask } from "@/lib/tasks";
import { ReplyCard } from "./ReplyCard";
import { SendReply } from "./SendReply";
import { Button, Problem, fieldStyle } from "./ui";

interface Reply { text: string; original: string; translated: boolean; audioBase64: string | null }

// Replies made since the page opened. Playing or switching back never calls the API again.
const made = new Map<string, Reply>();

const LANGUAGES = Object.keys(LANGUAGE_NAMES) as AskLanguage[];

export function TellScreen({
  task,
  onChange,
  onTold,
}: {
  task: SavedTask;
  onChange: (change: Partial<SavedTask>) => void;
  onTold: () => void;
}) {
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState("");
  const asker = task.understood.askedBy;
  if (!asker) return null;
  const key = `${task.id}:${task.language}`;
  const reply = made.get(key);
  const replyText = reply?.text ?? task.replyText;

  async function make() {
    if (working || !asker) return;
    setWorking(true);
    setProblem("");
    try {
      const answer = await post<Reply>("/api/reply", {
        askedBy: asker,
        confirmedFacts: confirmedFacts(task),
        language: task.language,
      });
      made.set(key, answer);
      onChange({ replyText: answer.text });
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl leading-tight font-bold">Tell {asker.name}</h1>
      <label className="flex flex-col gap-1">
        <span className="text-soft">{asker.name} hears it in</span>
        <select
          className={fieldStyle}
          value={task.language}
          disabled={working}
          onChange={(event) => {
            const language = event.target.value as AskLanguage;
            setProblem("");
            onChange({ language, replyText: made.get(`${task.id}:${language}`)?.text ?? null });
          }}
        >
          {LANGUAGES.map((code) => <option key={code} value={code}>{LANGUAGE_NAMES[code]}</option>)}
        </select>
      </label>
      {problem && <Problem>{problem}</Problem>}
      {reply ? (
        <>
          {!reply.translated && (
            <p role="status" className="text-soft">This one stayed in English, because the translation did not pass our check.</p>
          )}
          <ReplyCard key={key} name={asker.name} text={reply.text} audioBase64={reply.audioBase64} onTold={onTold} />
          {reply.original !== reply.text && <p className="text-soft">In English: {reply.original}</p>}
        </>
      ) : (
        <>
          {task.replyText && <p className="text-2xl leading-snug font-semibold">{task.replyText}</p>}
          <Button look="main" onClick={make} disabled={working}>
            {working ? "Making the voice reply…" : "Make the voice reply"}
          </Button>
        </>
      )}
      {replyText && <SendReply key={replyText} name={asker.name} text={replyText} onSent={onTold} />}
    </div>
  );
}
