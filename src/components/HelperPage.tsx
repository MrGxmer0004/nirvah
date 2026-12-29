"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, post } from "@/lib/api";
import { MAX_HELP_NOTE, type HelpAnswer, type HelpPage } from "@/lib/help";
import { useText } from "@/lib/language";
import { LanguageMenu } from "./LanguageMenu";
import { MinusIcon, Spinner, TickIcon } from "./icons";
import { Accented, BigTick, Button, Card, Problem, RoundIcon, SafeNote, Screen, fieldStyle, quoteStyle, titleStyle } from "./ui";

/** What a helper sees at /h/[helpCode]. No login and no app. */
export function HelperPage({ helpCode, page }: { helpCode: string; page: HelpPage | "gone" | "failed" }) {
  const { lang } = useText();
  return (
    <div lang={lang} className="flex flex-1 flex-col gap-6">
      <LanguageMenu />
      {typeof page === "string" ? <NoPage why={page} /> : <Question helpCode={helpCode} page={page} />}
    </div>
  );
}

function NoPage({ why }: { why: "gone" | "failed" }) {
  const { t } = useText();
  return (
    <Screen buttons={why === "failed" && <Button look="main" onClick={() => location.reload()}>{t("tryAgain")}</Button>}>
      <Card className="flex flex-col gap-3 text-center">
        <RoundIcon look="calm"><MinusIcon /></RoundIcon>
        <h1 className={titleStyle}>{t(why === "gone" ? "linkGone" : "pageFailed")}</h1>
        {why === "gone" && <p className="text-soft">{t("askForNew")}</p>}
      </Card>
    </Screen>
  );
}

function Question({ helpCode, page }: { helpCode: string; page: HelpPage }) {
  const { t } = useText();
  const [answer, setAnswer] = useState(page.answer);
  const [changing, setChanging] = useState(false);
  const [sending, setSending] = useState<HelpAnswer | null>(null);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<"helpOffline" | "helpLate" | "failed" | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const answered = answer !== null && !changing;

  // The screen changes under the finger, so a screen reader is taken to the new heading.
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) heading.current?.focus();
    first.current = false;
  }, [answered]);

  async function send(choice: HelpAnswer) {
    if (sending) return;
    setSending(choice);
    setProblem(null);
    try {
      const saved = await post<HelpPage>(`/api/help/${helpCode}`, { answer: choice, note });
      setAnswer(saved.answer);
      setChanging(false);
    } catch (error) {
      setProblem(!(error instanceof ApiError) ? "helpOffline" : error.status === 409 ? "helpLate" : "failed");
    } finally {
      setSending(null);
    }
  }

  if (answered) {
    return (
      <Screen buttons={<Button onClick={() => setChanging(true)}>{t("changeAnswer")}</Button>}>
        <Card className="flex flex-col gap-3 text-center">
          {answer === "yes" ? <BigTick /> : <RoundIcon look="calm"><MinusIcon /></RoundIcon>}
          <h1 ref={heading} tabIndex={-1} className={`${titleStyle} outline-none!`}>{t("helpThanks")} {t("helpSeen", { name: page.owner })}</h1>
          <p className="text-soft">{t(answer === "yes" ? "youSaidYes" : "youSaidNo")}</p>
        </Card>
      </Screen>
    );
  }

  return (
    <div className="fade-in flex flex-1 flex-col gap-6">
      <h1 ref={heading} tabIndex={-1} className={`${titleStyle} outline-none!`}>
        <Accented text={t("helpTitle", { name: page.owner })} accent={page.owner} />
      </h1>
      <Card>
        <p lang="hi-Latn" className={`${quoteStyle} whitespace-pre-wrap wrap-anywhere`}>{page.text}</p>
      </Card>
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap">
        <Button look="main" disabled={sending !== null} onClick={() => send("yes")}>
          {sending === "yes" ? <><Spinner />{t("sending")}</> : <><TickIcon />{t("helpYes")}</>}
        </Button>
        <Button className="min-h-14 w-full" disabled={sending !== null} onClick={() => send("no")}>
          {sending === "no" ? <><Spinner />{t("sending")}</> : t("cannot")}
        </Button>
        {problem && <div className="lg:basis-full"><Problem>{t(problem)}</Problem></div>}
      </div>
      <label className="flex flex-col gap-1">
        <span className="font-medium">{t("helpNote")}</span>
        <span id="note-hint" className="text-soft">{t("helpOptional")}</span>
        <textarea
          className={`${fieldStyle} min-h-24 resize-none`}
          maxLength={MAX_HELP_NOTE}
          aria-describedby="note-hint"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      {changing && <Button look="quiet" disabled={sending !== null} onClick={() => { setChanging(false); setProblem(null); }}>{t("keepAnswer")}</Button>}
      <SafeNote>{t("helpSafe")}</SafeNote>
    </div>
  );
}
