"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { post } from "@/lib/api";
import { forgetSent, useAskCodeOf } from "@/lib/askerMemory";
import { askerText, type AskerText } from "@/lib/askerText";
import type { AskLanguage } from "@/lib/asks";
import { dayAndTime } from "@/lib/indiaTime";
import { useText } from "@/lib/language";
import type { StatusView } from "@/lib/store";
import { CalendarIcon, ClockIcon, MinusIcon, PauseIcon, PlayIcon, Spinner } from "./icons";
import { Accented, BigTick, Button, Card, Problem, RoundIcon, Screen, buttonStyles, quoteStyle, titleStyle } from "./ui";

/** Keeps a day and its month on one line: "28 December". */
const together = (line: string) => line.replace(/(\d) (?=\p{L})/gu, "$1\u00a0");

/** What the asker sees at /s/[statusCode]. */
export function StatusCard({ statusCode, view }: { statusCode: string; view: StatusView }) {
  const router = useRouter();
  // Only the browser that sent the ask knows the way back to the ask page.
  const askCode = useAskCodeOf(statusCode);
  const { owner, status, promisedAt, replyText, language } = view;
  const words = askerText(language);

  // The answer may have changed while the page was in the background.
  useEffect(() => {
    const onShow = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [router]);

  const line = {
    new: words.new(owner),
    promised: words.promised(owner, promisedAt ? dayAndTime(promisedAt) : ""),
    declined: words.declined(owner),
    done: words.done,
  }[status];

  const sign = {
    new: <RoundIcon look="soft"><ClockIcon /></RoundIcon>,
    promised: <RoundIcon look="strong"><CalendarIcon /></RoundIcon>,
    declined: <RoundIcon look="calm"><MinusIcon /></RoundIcon>,
    done: <BigTick />,
  }[status];
  // Once it is done, what they came to read is the reply.
  const replyFirst = status === "done" && replyText;

  return (
    <Screen
      lang={words.lang}
      buttons={status === "done" && askCode && (
        <a className={`${buttonStyles.second} wrap-anywhere`} href={`/ask/${askCode}`} onClick={() => forgetSent(askCode)}>
          {words.another(owner)}
        </a>
      )}
    >
      <Card className="flex flex-col gap-4 text-center">
        {sign}
        <h1 role="status" className={replyFirst ? "text-xl font-medium text-accent" : titleStyle}>
          <Accented text={together(line)} accent={status === "promised" && promisedAt ? together(dayAndTime(promisedAt)) : ""} />
        </h1>
        {replyText && (
          <p className={`${replyFirst ? "font-serif text-[2rem] leading-tight break-words [&:not(:lang(en))]:text-[1.625rem] [&:not(:lang(en))]:leading-snug" : quoteStyle} whitespace-pre-wrap`}>
            {replyText}
          </p>
        )}
        {replyFirst && <PlayReply statusCode={statusCode} words={words} language={language} />}
      </Card>
    </Screen>
  );
}

function PlayReply({ statusCode, words, language }: { statusCode: string; words: AskerText; language: AskLanguage }) {
  const { problem: problemText } = useText(language);
  const audio = useRef<HTMLAudioElement>(null);
  const [ready, setReady] = useState(false);
  const [working, setWorking] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [problem, setProblem] = useState("");

  async function toggle() {
    const player = audio.current;
    if (!player || working) return;
    if (playing) return player.pause();
    setProblem("");
    if (!ready) {
      setWorking(true);
      try {
        const { audioBase64 } = await post<{ audioBase64: string }>(`/api/status/${statusCode}/voice`, {});
        player.src = `data:audio/mpeg;base64,${audioBase64}`;
        setReady(true);
      } catch (error) {
        setProblem(problemText(error));
        return;
      } finally {
        setWorking(false);
      }
    }
    // Some phones only play straight after a tap. Then the next tap plays it, with no new request.
    player.play().catch(() => setPlaying(false));
  }

  return (
    <>
      <audio ref={audio} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
      <Button look="main" className="lg:self-center" disabled={working} onClick={toggle}>
        {working ? <Spinner /> : playing ? <PauseIcon /> : <PlayIcon />}
        {working ? words.makingVoice : playing ? words.pause : words.play}
      </Button>
      {problem && <Problem>{problem}</Problem>}
    </>
  );
}
