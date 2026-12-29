"use client";

import { useState } from "react";
import { post } from "@/lib/api";
import { LANGUAGE_NAMES, type AskLanguage } from "@/lib/asks";
import { useText } from "@/lib/language";
import { savedNames } from "@/lib/names";
import type { SignedReply } from "@/lib/ownVoice";
import { confirmedFacts, replyForPage, type SavedTask } from "@/lib/tasks";
import { Spinner, TickIcon } from "./icons";
import { OwnVoice } from "./OwnVoice";
import { ReplyCard } from "./ReplyCard";
import { SendReply } from "./SendReply";
import { Button, Card, Problem, fieldStyle, quoteStyle, titleStyle } from "./ui";

interface Reply { text: string; spoken: string; original: string; translated: boolean; audioBase64: string | null; signed: SignedReply | null }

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
  const { t, problem: problemText } = useText();
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState("");
  // In page memory only, for the reply it was made from.
  const [own, setOwn] = useState<{ replyId: string; audio: string } | null>(null);
  const asker = task.understood.askedBy;
  if (!asker) return null;
  // The facts are part of the key: when a helper changes their mind, the reply made before is no longer true.
  const keyFor = (language: AskLanguage) => [task.id, language, ...confirmedFacts(task)].join("\n");
  const key = keyFor(task.language);
  const reply = made.get(key);
  const replyText = reply?.text ?? task.replyText;
  const ownVoice = own && own.replyId === reply?.id ? own.audio : null;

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
      <h1 className={titleStyle}>{t("tellName", { name: asker.name })}</h1>
      {task.steps.filter(({ help }) => help?.answer === "yes").map(({ id, to, help }) => (
        <Card key={id} aria-label={t("saidYes", { name: to })} className="flex flex-col gap-2">
          <p className="flex gap-2 text-good [&>svg]:mt-0.5"><TickIcon />{t("saidYes", { name: to })}</p>
          {help?.note && <blockquote className={`${quoteStyle} whitespace-pre-wrap`}>{help.note}</blockquote>}
        </Card>
      ))}
      {/* Someone who sent an ask has already chosen their language. */}
      {!task.askId && (
        <label className="flex flex-col gap-1">
          <span className="text-soft">{t("hearsItIn", { name: asker.name })}</span>
          <select
            className={`${fieldStyle} min-h-13`}
            value={task.language}
            disabled={working}
            onChange={(event) => {
              const language = event.target.value as AskLanguage;
              setProblem("");
              const before = made.get(keyFor(language));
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
            <p role="status" className="text-soft">{t("stayedEnglish")}</p>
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
          {reply.signed && (
            <OwnVoice
              key={`own-${reply.id}`}
              reply={reply.signed}
              audioBase64={ownVoice}
              onMade={(audio) => setOwn({ replyId: reply.id, audio })}
              onRemake={() => make()}
            />
          )}
          {task.askId && onPage && onPage !== reply.text && <p className="text-soft">{t("onTheirPage", { name: asker.name })} <span lang="hi">{onPage}</span></p>}
          {reply.original !== reply.text && <p className="text-soft">{t("inEnglish")} {reply.original}</p>}
        </>
      ) : (
        <>
          {task.replyText && <p className={quoteStyle}>{task.replyText}</p>}
          <Button look="main" onClick={() => make()} disabled={working}>
            {working ? <><Spinner />{t("makingReply")}</> : t("makeReply")}
          </Button>
        </>
      )}
      {replyText && (
        <SendReply
          key={`${reply?.id ?? replyText}${ownVoice ? " own" : ""}`}
          name={asker.name}
          text={replyText}
          audioBase64={reply?.audioBase64 ?? null}
          ownVoice={ownVoice}
          language={task.language}
          isMain={reply !== undefined}
          toldLabel={reply && (telling ? t("saving") : task.askId ? t("showOnPage", { name: asker.name }) : t("toldThem"))}
          working={telling}
          onSent={onTold}
        />
      )}
    </div>
  );
}
