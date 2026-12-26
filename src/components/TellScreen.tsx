"use client";

import { useState } from "react";
import { post, problemText } from "@/lib/api";
import { ASK_LANGUAGES, canSpeak } from "@/lib/askLanguages";
import { confirmedFacts, type SavedTask } from "@/lib/tasks";
import type { LanguageCode } from "@/lib/types";
import { ReplyCard } from "./ReplyCard";
import { SendReply } from "./SendReply";
import { Button, Problem } from "./ui";

interface Reply { text: string; audioBase64: string | null }

// Replies made since the page opened. Playing or switching back never calls the API again.
const made = new Map<string, Reply>();

const LANGUAGES: { code: LanguageCode; label: string }[] = [
  { code: "hi-IN", label: "Hindi" },
  { code: "en-IN", label: "English" },
];

export function TellScreen({
  task,
  onChange,
  telling,
  onTold,
}: {
  task: SavedTask;
  onChange: (change: Partial<SavedTask>) => void;
  telling: boolean;
  onTold: (replyText: string | null) => void;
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
      {task.askLanguage && !canSpeak(task.askLanguage) && (
        <p className="text-soft">
          {asker.name} chose <span lang={task.askLanguage}>{ASK_LANGUAGES[task.askLanguage]}</span>. The reply is in English for now.
        </p>
      )}
      {/* Someone who sent an ask has already chosen their language. */}
      {!task.askId && <div role="group" aria-label="Reply language" className="grid grid-cols-2 gap-3">
        {LANGUAGES.map(({ code, label }) => (
          <Button
            key={code}
            aria-pressed={task.language === code}
            disabled={working}
            className={task.language === code ? "border-accent! bg-accent-soft!" : ""}
            onClick={() => onChange({ language: code, replyText: made.get(`${task.id}:${code}`)?.text ?? null })}
          >
            {label}
          </Button>
        ))}
      </div>}
      {problem && <Problem>{problem}</Problem>}
      {reply ? (
        <ReplyCard
          key={key}
          name={asker.name}
          text={reply.text}
          audioBase64={reply.audioBase64}
          toldLabel={telling ? "Saving…" : task.askId ? `Show it on ${asker.name}'s page` : "Told them"}
          working={telling}
          onTold={() => onTold(reply.text)}
        />
      ) : (
        <>
          {task.replyText && <p className="text-2xl leading-snug font-semibold">{task.replyText}</p>}
          <Button look="main" onClick={make} disabled={working}>
            {working ? "Making the voice reply…" : "Make the voice reply"}
          </Button>
        </>
      )}
      {replyText && <SendReply key={replyText} name={asker.name} text={replyText} onSent={() => onTold(replyText)} />}
    </div>
  );
}
