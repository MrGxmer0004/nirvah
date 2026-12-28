"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, post } from "@/lib/api";
import { useStored, writeStored } from "@/lib/browserStore";
import { MAX_HELP_NOTE, type HelpAnswer, type HelpPage } from "@/lib/help";
import { MinusIcon, Spinner, TickIcon } from "./icons";
import { Accented, BigTick, Button, Card, Problem, RoundIcon, SafeNote, Screen, fieldStyle, quoteStyle, titleStyle } from "./ui";

type Language = "en" | "hi";
const LANGUAGE_KEY = "nirvah.helper-language.v1";
const LANGUAGES: [Language, string][] = [["en", "English"], ["hi", "हिन्दी"]];

// The Hindi says nothing that shows whether the helper is a man or a woman.
const WORDS = {
  en: {
    language: "Language",
    title: (owner: string) => `${owner} asked for your help`,
    yes: "Yes, I'll do it",
    no: "I can't",
    note: "Add a few words",
    optional: "Only if you want to",
    safe: "Nirvah never asks for an OTP, a PIN or money.",
    sending: "Sending…",
    thanks: "Thank you.",
    seen: (owner: string) => `${owner} will see your answer.`,
    saidYes: "You said yes.",
    saidNo: "You said you can't.",
    change: "Change my answer",
    keep: "Keep my answer",
    offline: "There is no internet right now, so your answer was not sent. Try again.",
    late: "It's been more than a day, so the answer can't be changed here. Please tell them yourself.",
    failed: "That didn't work. Try again.",
    gone: "This link doesn't work any more.",
    askAgain: "Ask the person who sent it for a new one.",
    pageFailed: "The page could not be opened. Try again in a minute.",
    again: "Try again",
  },
  hi: {
    language: "भाषा",
    title: (owner: string) => `${owner} को आपकी मदद चाहिए`,
    yes: "हाँ, हो जाएगा",
    no: "नहीं हो पाएगा",
    note: "कुछ कहना है?",
    optional: "चाहें तो लिख दें",
    safe: "Nirvah कभी OTP, PIN या पैसे नहीं माँगता।",
    sending: "भेज रहे हैं…",
    thanks: "शुक्रिया।",
    seen: (owner: string) => `${owner} को आपका जवाब दिख जाएगा।`,
    saidYes: "आपका जवाब: हाँ।",
    saidNo: "आपका जवाब: नहीं हो पाएगा।",
    change: "जवाब बदलें",
    keep: "जवाब वही रहने दें",
    offline: "अभी इंटरनेट नहीं है, इसलिए जवाब नहीं गया। फिर से कोशिश करें।",
    late: "एक दिन से ज़्यादा हो गया है, इसलिए जवाब यहाँ नहीं बदल सकते। उन्हें खुद बता दें।",
    failed: "बात नहीं बनी। फिर से कोशिश करें।",
    gone: "यह लिंक अब काम नहीं करता।",
    askAgain: "जिसने भेजा था, उनसे नया लिंक माँग लें।",
    pageFailed: "पेज नहीं खुला। एक मिनट बाद फिर से कोशिश करें।",
    again: "फिर से कोशिश करें",
  },
} as const;

/** What a helper sees at /h/[helpCode]. No login and no app. */
export function HelperPage({ helpCode, page }: { helpCode: string; page: HelpPage | "gone" | "failed" }) {
  const language: Language = useStored("local", LANGUAGE_KEY) === "hi" ? "hi" : "en";
  const words = WORDS[language];
  return (
    <div lang={language} className="flex flex-1 flex-col gap-6">
      <fieldset className="flex gap-2">
        <legend className="sr-only">{words.language}</legend>
        {LANGUAGES.map(([code, name]) => (
          <label
            key={code}
            lang={code}
            className="flex min-h-12 cursor-pointer items-center rounded-box border border-line bg-card px-4 font-medium has-checked:border-accent has-checked:bg-accent-soft has-checked:text-accent has-focus-visible:outline-3 has-focus-visible:outline-accent"
          >
            <input type="radio" name="language" className="sr-only" checked={language === code} onChange={() => writeStored("local", LANGUAGE_KEY, code)} />
            {name}
          </label>
        ))}
      </fieldset>
      {typeof page === "string" ? <NoPage why={page} language={language} /> : <Question helpCode={helpCode} page={page} language={language} />}
    </div>
  );
}

function NoPage({ why, language }: { why: "gone" | "failed"; language: Language }) {
  const words = WORDS[language];
  return (
    <Screen lang={language} buttons={why === "failed" && <Button look="main" onClick={() => location.reload()}>{words.again}</Button>}>
      <Card className="flex flex-col gap-3 text-center">
        <RoundIcon look="calm"><MinusIcon /></RoundIcon>
        <h1 className={titleStyle}>{why === "gone" ? words.gone : words.pageFailed}</h1>
        {why === "gone" && <p className="text-soft">{words.askAgain}</p>}
      </Card>
    </Screen>
  );
}

function Question({ helpCode, page, language }: { helpCode: string; page: HelpPage; language: Language }) {
  const words = WORDS[language];
  const [answer, setAnswer] = useState(page.answer);
  const [changing, setChanging] = useState(false);
  const [sending, setSending] = useState<HelpAnswer | null>(null);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<"offline" | "late" | "failed" | null>(null);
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
      setProblem(!(error instanceof ApiError) ? "offline" : error.status === 409 ? "late" : "failed");
    } finally {
      setSending(null);
    }
  }

  if (answered) {
    return (
      <Screen lang={language} buttons={<Button onClick={() => setChanging(true)}>{words.change}</Button>}>
        <Card className="flex flex-col gap-3 text-center">
          {answer === "yes" ? <BigTick /> : <RoundIcon look="calm"><MinusIcon /></RoundIcon>}
          <h1 ref={heading} tabIndex={-1} className={`${titleStyle} outline-none!`}>{words.thanks} {words.seen(page.owner)}</h1>
          <p className="text-soft">{answer === "yes" ? words.saidYes : words.saidNo}</p>
        </Card>
      </Screen>
    );
  }

  return (
    <div className="fade-in flex flex-1 flex-col gap-6">
      <h1 ref={heading} tabIndex={-1} className={`${titleStyle} outline-none!`}>
        <Accented text={words.title(page.owner)} accent={page.owner} />
      </h1>
      <Card>
        <p lang="hi-Latn" className={`${quoteStyle} whitespace-pre-wrap wrap-anywhere`}>{page.text}</p>
      </Card>
      <div className="flex flex-col gap-3">
        <Button look="main" disabled={sending !== null} onClick={() => send("yes")}>
          {sending === "yes" ? <><Spinner />{words.sending}</> : <><TickIcon />{words.yes}</>}
        </Button>
        <Button className="min-h-14 w-full" disabled={sending !== null} onClick={() => send("no")}>
          {sending === "no" ? <><Spinner />{words.sending}</> : words.no}
        </Button>
        {problem && <Problem>{words[problem]}</Problem>}
      </div>
      <label className="flex flex-col gap-1">
        <span className="font-medium">{words.note}</span>
        <span id="note-hint" className="text-soft">{words.optional}</span>
        <textarea
          className={`${fieldStyle} min-h-24 resize-none`}
          maxLength={MAX_HELP_NOTE}
          aria-describedby="note-hint"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      {changing && <Button look="quiet" disabled={sending !== null} onClick={() => { setChanging(false); setProblem(null); }}>{words.keep}</Button>}
      <SafeNote>{words.safe}</SafeNote>
    </div>
  );
}
