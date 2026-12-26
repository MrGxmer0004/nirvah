"use client";

import { useState } from "react";
import { post, problemText } from "@/lib/api";
import { askerText } from "@/lib/askerText";
import { forgetSent, rememberSent, useSent } from "@/lib/askerMemory";
import { LANGUAGE_NAMES, type AskLanguage } from "@/lib/asks";
import { dayAndTime, endOfDay, endOfWeek, inDays, indiaDay } from "@/lib/indiaTime";
import { buildSmsLink } from "@/lib/sms";
import type { Relation } from "@/lib/types";
import { HoldToSpeak } from "./HoldToSpeak";
import { Accented, Button, Card, Choices, Problem, buttonStyles, fieldStyle, titleStyle } from "./ui";

const MAX_TEXT = 500;
type When = "today" | "tomorrow" | "thisWeek" | "pickDay" | "noHurry";

/** Null for "No hurry", undefined while there is no answer yet. */
function timeOf(when: When | null, day: string, now: number): string | null | undefined {
  switch (when) {
    case "today": return endOfDay(indiaDay(now), now);
    case "tomorrow": return endOfDay(inDays(1, now), now);
    case "thisWeek": return endOfDay(endOfWeek(now), now);
    case "pickDay": return endOfDay(day, now) ?? undefined;
    case "noHurry": return null;
    case null: return undefined;
  }
}

/** What a choice means right now. */
function choiceNow(when: When | null, day: string) {
  const now = Date.now();
  const at = timeOf(when, day, now);
  return { at, passed: !!at && new Date(at).getTime() <= now, today: indiaDay(now) };
}

/** What the asker sees at /ask/[askCode]. */
export function AskForm({ askCode, owner }: { askCode: string; owner: string }) {
  const sent = useSent(askCode);
  const [language, setLanguage] = useState<AskLanguage>("en-IN");
  const [text, setText] = useState("");
  const [when, setWhen] = useState<When | null>(null);
  const [day, setDay] = useState("");
  const [chosen, setChosen] = useState<ReturnType<typeof choiceNow> | null>(null);
  const [name, setName] = useState("");
  const [relation, setRelation] = useState<Relation | null>(null);
  const [tellMe, setTellMe] = useState(true);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState("");
  const words = askerText(language);

  if (sent) return <SentAsk askCode={askCode} owner={owner} sent={sent} language={language} />;

  function choose(nextWhen: When, nextDay: string) {
    setWhen(nextWhen);
    setDay(nextDay);
    setChosen(choiceNow(nextWhen, nextDay));
    setProblem("");
  }

  async function send() {
    if (working) return;
    const { at: suggestedAt, passed } = choiceNow(when, day);
    if (!text.trim()) return setProblem(words.needText);
    if (suggestedAt === undefined) return setProblem(words.needWhen);
    if (passed) return setProblem(words.dayPassed);
    if (!name.trim()) return setProblem(words.needName);
    if (!relation) return setProblem(words.needRelation(owner));
    setWorking(true);
    setProblem("");
    try {
      const { statusCode } = await post<{ statusCode: string }>("/api/asks", {
        askCode, from: { name: name.trim(), relation }, language, text, suggestedAt, tellMe,
      });
      rememberSent(askCode, { statusCode, text: text.trim() });
      setText("");
      setWhen(null);
      window.scrollTo(0, 0);
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setWorking(false);
    }
  }

  return (
    <form
      noValidate
      lang={words.lang}
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <label className="flex items-center justify-between gap-3">
        <span className="text-soft">{words.language}</span>
        <select
          className={`${fieldStyle} min-h-12 w-auto!`}
          value={language}
          onChange={(event) => setLanguage(event.target.value as AskLanguage)}
        >
          {Object.entries(LANGUAGE_NAMES).map(([code, label]) => (
            <option key={code} value={code} lang={code}>{label}</option>
          ))}
        </select>
      </label>

      <div className="flex flex-col gap-3">
        <h1 className={titleStyle}>
          <label htmlFor="ask"><Accented text={words.what(owner)} accent={owner} /></label>
        </h1>
        <textarea
          id="ask"
          className={`${fieldStyle} min-h-32 resize-none`}
          placeholder={words.whatHint}
          value={text}
          maxLength={MAX_TEXT}
          disabled={working}
          onChange={(event) => setText(event.target.value)}
        />
        <HoldToSpeak
          disabled={working}
          onProblem={setProblem}
          onText={(spoken) => setText((typed) => (typed.trim() ? `${typed.trim()} ${spoken}` : spoken).slice(0, MAX_TEXT))}
        />
      </div>

      <div className="flex flex-col gap-3">
        <Choices
          legend={words.when}
          name="when"
          options={[["today", words.today], ["tomorrow", words.tomorrow], ["thisWeek", words.thisWeek], ["pickDay", words.pickDay], ["noHurry", words.noHurry]]}
          value={when}
          onChoose={(next) => choose(next, day)}
        />
        {when === "pickDay" && (
          <label className="flex flex-col gap-1">
            <span className="font-medium">{words.day}</span>
            <input
              type="date"
              className={`${fieldStyle} min-h-12 min-w-0 appearance-none`}
              value={day}
              min={chosen?.today}
              onChange={(event) => choose("pickDay", event.target.value)}
            />
          </label>
        )}
        {when && chosen?.at && !chosen.passed && <p className="text-soft" role="status">{words.by(dayAndTime(chosen.at))}</p>}
      </div>

      <label className="flex flex-col gap-1">
        <span className="font-serif text-[1.75rem] leading-tight">{words.name}</span>
        <input
          className={fieldStyle}
          value={name}
          maxLength={60}
          autoComplete="name"
          onChange={(event) => setName(event.target.value)}
        />
      </label>

      <Choices
        legend={words.relation(owner)}
        name="relation"
        options={[["parent", words.parent], ["family", words.family], ["friend", words.friend], ["other", words.other]]}
        value={relation}
        onChoose={setRelation}
      />

      <label className="flex min-h-12 items-center gap-3">
        <input type="checkbox" className="size-6 accent-accent" checked={tellMe} onChange={(event) => setTellMe(event.target.checked)} />
        <span>{words.tellMe}</span>
      </label>

      {problem && <Problem>{problem}</Problem>}
      <Button type="submit" look="main" disabled={working}>{working ? words.sending : words.send}</Button>
      <p className="text-soft">{words.safe}</p>
    </form>
  );
}

function SentAsk({ askCode, owner, sent, language }: {
  askCode: string;
  owner: string;
  sent: { statusCode: string; text: string };
  language: AskLanguage;
}) {
  const [copied, setCopied] = useState(false);
  const words = askerText(language);
  const path = `/s/${sent.statusCode}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(location.origin + path);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div lang={words.lang} className="flex flex-col gap-6">
      <h1 role="status" className={titleStyle}><Accented text={words.sent(owner)} accent={owner} /></h1>
      <Card className="flex flex-col gap-4">
        <p>{words.sentPage}</p>
        <a className={buttonStyles.main} href={path}>{words.openPage}</a>
        <Button onClick={copy}>{copied ? words.copied : words.copy}</Button>
      </Card>
      <a className={buttonStyles.second} href={buildSmsLink("", words.smsText(owner, sent.text))}>{words.sms(owner)}</a>
      <Button look="quiet" onClick={() => forgetSent(askCode)}>{words.another(owner)}</Button>
    </div>
  );
}
