"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import { post } from "@/lib/api";
import { askerText } from "@/lib/askerText";
import { forgetSent, phoneSecret, rememberSent, useSent } from "@/lib/askerMemory";
import { LANGUAGE_NAMES, type AskLanguage } from "@/lib/asks";
import { dayAndTime, endOfDay, endOfWeek, inDays, indiaDay } from "@/lib/indiaTime";
import { pickLanguage, useLanguage, useText } from "@/lib/language";
import { addWords } from "@/lib/recording";
import { timeInWords } from "@/lib/saidTime";
import type { Relation } from "@/lib/types";
import { MessageLink } from "./MessageLink";
import { TapToSpeak } from "./TapToSpeak";
import { ArrowRightIcon, ClockIcon, CopyIcon, GlobeIcon, Spinner, TickIcon } from "./icons";
import { Accented, BigTick, Button, Card, Choices, Problem, SafeNote, Screen, buttonStyles, fieldStyle, titleStyle } from "./ui";

const MAX_TEXT = 500;
type When = "today" | "tomorrow" | "thisWeek" | "pickDay" | "noHurry";

type Field = "ask" | "mic" | "when" | "day" | "name" | "relation" | "send";

/** Brings the first missing answer into view, ready to be filled in. */
function goTo(field: Field) {
  const answer = document.getElementById(field);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  answer?.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
  answer?.focus({ preventScroll: true });
}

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

/** What a choice means at this moment. A time in the asker's own words counts, so "tomorrow at 10 am" needs no choice at all. */
function choiceAt(when: When | null, day: string, text: string, now: number) {
  const picked = when === null ? timeInWords(text, now) ?? undefined : timeOf(when, day, now);
  const at = when && picked ? timeInWords(text, now, picked) ?? picked : picked;
  return { at, passed: !!at && new Date(at).getTime() <= now, today: indiaDay(now) };
}

const choiceNow = (when: When | null, day: string, text: string) => choiceAt(when, day, text, Date.now());

/** What the asker sees at /ask/[askCode]. */
export function AskForm({ askCode, owner }: { askCode: string; owner: string }) {
  const sent = useSent(askCode);
  const language = useLanguage();
  const { problem: problemText, t } = useText();
  const [text, setText] = useState("");
  const [when, setWhen] = useState<When | null>(null);
  const [day, setDay] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [choosing, setChoosing] = useState(false);
  const [name, setName] = useState("");
  const [relation, setRelation] = useState<Relation | null>(null);
  const [tellMe, setTellMe] = useState(true);
  const [working, setWorking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [problem, setProblem] = useState<{ field: Field; text: string } | null>(null);
  const words = askerText(language);
  const chosen = choiceAt(when, day, text, now);
  const found = when === null && !choosing ? chosen.at : null;

  if (sent) return <SentAsk askCode={askCode} owner={owner} sent={sent} language={language} />;

  function choose(nextWhen: When, nextDay: string) {
    setWhen(nextWhen);
    setDay(nextDay);
    setNow(Date.now());
    setProblem(null);
  }

  async function send() {
    if (working || speaking) return;
    const { at: suggestedAt, passed } = choiceNow(when, day, text);
    const missing = (field: Field, text: string) => {
      setProblem({ field, text });
      goTo(field);
    };
    if (!text.trim()) return missing("ask", words.needText);
    // The question is asked only now, when the words name no time. It has to be on the screen before we can go to it.
    if (suggestedAt === undefined) flushSync(() => setChoosing(true));
    if (suggestedAt === undefined) return missing(when === "pickDay" ? "day" : "when", words.needWhen);
    if (passed) return missing(when === "pickDay" ? "day" : "when", words.dayPassed);
    if (!name.trim()) return missing("name", words.needName);
    if (!relation) return missing("relation", words.needRelation(owner));
    setWorking(true);
    setProblem(null);
    try {
      const { statusCode } = await post<{ statusCode: string }>("/api/asks", {
        askCode, from: { name: name.trim(), relation }, language, text, suggestedAt, tellMe, phone: phoneSecret(),
      });
      rememberSent(askCode, { statusCode, text: text.trim() });
      setText("");
      setWhen(null);
      setChoosing(false);
      window.scrollTo(0, 0);
    } catch (error) {
      setProblem({ field: "send", text: problemText(error) });
    } finally {
      setWorking(false);
    }
  }

  /** The message beside the answer it is about. */
  const at = (field: Field) => (problem?.field === field ? problem.text : undefined);
  const marked = (field: Field) => ({ "aria-invalid": at(field) !== undefined, "aria-describedby": at(field) && `${field}-problem` });

  return (
    <form
      noValidate
      lang={words.lang}
      className="fade-in flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <label className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-soft"><GlobeIcon />{words.language}</span>
        <select
          className={`${fieldStyle} min-h-12 w-auto! min-w-0`}
          value={language}
          onChange={(event) => {
            pickLanguage(event.target.value as AskLanguage);
            setProblem(null);
          }}
        >
          {Object.entries(LANGUAGE_NAMES).map(([code, label]) => (
            <option key={code} value={code} lang={code}>{label}</option>
          ))}
        </select>
      </label>

      <h1 className={titleStyle}>
        <label htmlFor="ask"><Accented text={words.what(owner)} accent={owner} /></label>
      </h1>

      <Card className="flex flex-col gap-4">
        <textarea
          id="ask"
          className={`${fieldStyle} min-h-32 resize-none`}
          placeholder={words.whatHint}
          value={text}
          maxLength={MAX_TEXT}
          disabled={working}
          {...marked("ask")}
          onChange={(event) => {
            setText(event.target.value);
            setChoosing(false);
            setNow(Date.now());
            setProblem(null);
          }}
        />
        {at("ask") && <Problem id="ask-problem">{at("ask")}</Problem>}
        <TapToSpeak
          disabled={working}
          language={language}
          onBusy={setSpeaking}
          onProblem={(message) => setProblem(message ? { field: "mic", text: message } : null)}
          onText={(spoken) => {
            setText((typed) => addWords(typed, spoken, MAX_TEXT));
            setChoosing(false);
            setNow(Date.now());
            setProblem(null);
          }}
        />
        {at("mic") && <Problem>{at("mic")}</Problem>}

        {(found || choosing || when) && <div className="mt-2 flex flex-col gap-3 border-t border-line pt-5">
          {found ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="flex gap-2 font-medium [&>svg]:mt-0.5" role="status"><ClockIcon />{words.by(dayAndTime(found))}</p>
              <Button onClick={() => setChoosing(true)}>{t("changeTime")}</Button>
            </div>
          ) : <Choices
            legend={words.when}
            name="when"
            options={[["today", words.today], ["tomorrow", words.tomorrow], ["thisWeek", words.thisWeek], ["pickDay", words.pickDay], ["noHurry", words.noHurry]]}
            value={when}
            problem={at("when")}
            onChoose={(next) => choose(next, day)}
          />}
          {when === "pickDay" && (
            <label className="flex flex-col gap-1">
              <span className="font-medium">{words.day}</span>
              <input
                type="date"
                id="day"
                className={`${fieldStyle} min-h-12 min-w-0 appearance-none`}
                value={day}
                min={chosen.today}
                {...marked("day")}
                onChange={(event) => choose("pickDay", event.target.value)}
              />
            </label>
          )}
          {at("day") && <Problem id="day-problem">{at("day")}</Problem>}
          {when && chosen.at && !chosen.passed && (
            <p className="flex gap-2 text-soft [&>svg]:mt-0.5" role="status"><ClockIcon />{words.by(dayAndTime(chosen.at))}</p>
          )}
        </div>}
      </Card>

      <Card className="flex flex-col gap-6">
        <label className="flex flex-col gap-2">
          <span className="font-serif text-[1.75rem] leading-tight">{words.name}</span>
          <input
            id="name"
            className={fieldStyle}
            value={name}
            maxLength={60}
            autoComplete="name"
            {...marked("name")}
            onChange={(event) => {
              setName(event.target.value);
              setProblem(null);
            }}
          />
          {at("name") && <Problem id="name-problem">{at("name")}</Problem>}
        </label>

        <Choices
          legend={words.relation(owner)}
          name="relation"
          options={[["parent", words.parent], ["family", words.family], ["friend", words.friend], ["other", words.other]]}
          value={relation}
          problem={at("relation")}
          onChoose={(next) => {
            setRelation(next);
            setProblem(null);
          }}
        />
      </Card>

      <Card className="flex flex-col gap-4">
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" className="size-6 shrink-0 accent-accent" checked={tellMe} onChange={(event) => setTellMe(event.target.checked)} />
          <span>{words.tellMe}</span>
        </label>
        <SafeNote>{words.safe}</SafeNote>
        {at("send") && <Problem>{at("send")}</Problem>}
        <Button type="submit" look="main" disabled={working || speaking}>
          {working ? <><Spinner />{words.sending}</> : <>{words.send}<ArrowRightIcon /></>}
        </Button>
      </Card>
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
    <Screen
      lang={words.lang}
      buttons={
        <>
          <a className={buttonStyles.main} href={path}>{words.openPage}<ArrowRightIcon /></a>
          <Button onClick={copy}>{copied ? <><TickIcon />{words.copied}</> : <><CopyIcon />{words.copy}</>}</Button>
          <MessageLink
            className={`${buttonStyles.second} wrap-anywhere`}
            text={words.smsText(owner, sent.text)}
            label={words.sms(owner)}
            laptopLabel={words.whatsApp(owner)}
          />
          <Button look="quiet" className="wrap-anywhere" onClick={() => forgetSent(askCode)}>{words.another(owner)}</Button>
        </>
      }
    >
      <Card className="flex flex-col gap-4 text-center">
        <BigTick />
        <h1 role="status" className={titleStyle}><Accented text={words.sent(owner)} accent={owner} /></h1>
        <p>{words.sentPage}</p>
      </Card>
    </Screen>
  );
}
