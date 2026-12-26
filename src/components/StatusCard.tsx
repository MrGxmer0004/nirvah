"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { post, problemText } from "@/lib/api";
import { canSpeak } from "@/lib/askLanguages";
import { forgetSent, useAskCodeOf } from "@/lib/askerMemory";
import { askerText, type AskerText } from "@/lib/askerText";
import { dayAndTime } from "@/lib/indiaTime";
import type { StatusView } from "@/lib/store";
import { Accented, Button, Card, Problem, buttonStyles, quoteStyle, titleStyle } from "./ui";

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

  return (
    <Card className="flex flex-col gap-5">
      <h1 role="status" className={titleStyle}><Accented text={line} accent={status === "promised" && promisedAt ? dayAndTime(promisedAt) : ""} /></h1>
      {replyText && <p className={`${quoteStyle} whitespace-pre-wrap`}>{replyText}</p>}
      {status === "done" && replyText && canSpeak(language) && <PlayReply statusCode={statusCode} words={words} />}
      {status === "done" && askCode && (
        <a className={buttonStyles.second} href={`/ask/${askCode}`} onClick={() => forgetSent(askCode)}>
          {words.another(owner)}
        </a>
      )}
    </Card>
  );
}

function PlayReply({ statusCode, words }: { statusCode: string; words: AskerText }) {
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
      <Button look="main" disabled={working} onClick={toggle}>
        {!working && <span aria-hidden="true">{playing ? "❚❚" : "▶"}</span>}
        {working ? words.makingVoice : playing ? words.pause : words.play}
      </Button>
      {problem && <Problem>{problem}</Problem>}
    </>
  );
}
