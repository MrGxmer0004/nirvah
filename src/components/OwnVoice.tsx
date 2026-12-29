"use client";

import { useState } from "react";
import { get, post } from "@/lib/api";
import { askerText } from "@/lib/askerText";
import { useText } from "@/lib/language";
import type { SignedReply } from "@/lib/ownVoice";
import { recordingToWav } from "@/lib/wav";
import { PlayButton } from "./PlayButton";
import { TapToSpeak } from "./TapToSpeak";
import { Spinner } from "./icons";
import { Button, Card, Problem, quoteStyle } from "./ui";

const MAX_MS = 14_000; // Sarvam takes 15 seconds at most
const TOO_OLD_MS = 55 * 60 * 1000; // our server refuses a reply after an hour

interface Sentence { code: string; text: string; language: "hi-IN" | "en-IN" }

/** The user reads a sentence aloud, and hears this one reply in an AI copy of their own voice. */
export function OwnVoice({ reply, audioBase64, onMade, onRemake }: {
  reply: SignedReply;
  /** Their own voice, once it is made. */
  audioBase64: string | null;
  onMade: (audioBase64: string) => void;
  /** The reply is too old to be used here, so the user makes it again. */
  onRemake: () => void;
}) {
  const { t, language, problem: problemText } = useText();
  const [step, setStep] = useState<"closed" | "agree" | "read" | "old">("closed");
  const [agreed, setAgreed] = useState(false);
  const [sentence, setSentence] = useState<Sentence | null>(null);
  const [working, setWorking] = useState<"sentence" | "voice" | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [problem, setProblem] = useState("");
  const [broken, setBroken] = useState(false);

  async function nextSentence() {
    setWorking("sentence");
    try {
      setSentence(await get<Sentence>(`/api/own-voice${language === "hi-IN" ? "?in=hi" : ""}`));
      setStep("read");
    } catch (error) {
      setSentence(null);
      setProblem(problemText(error));
    } finally {
      setWorking(null);
    }
  }

  async function make(recording: Blob) {
    if (!sentence) return;
    setWorking("voice");
    setProblem("");
    try {
      const form = new FormData();
      form.append("voice", await recordingToWav(recording), "voice.wav");
      form.append("code", sentence.code);
      form.append("agreed", "yes");
      form.append("reply", JSON.stringify(reply));
      onMade((await post<{ audioBase64: string }>("/api/own-voice", form)).audioBase64);
      setStep("closed");
    } catch (error) {
      setProblem(problemText(error));
      // A sentence works only once.
      await nextSentence();
    } finally {
      setWorking(null);
    }
  }

  if (audioBase64) {
    return (
      <Card aria-label={t("ownVoiceLabel")} className="flex flex-col gap-3">
        <p className="font-medium">{t("ownVoiceLabel")}</p>
        {broken ? <Problem>{t("ownVoiceFailed")}</Problem> : <PlayButton audioBase64={audioBase64} onBroken={() => setBroken(true)} />}
      </Card>
    );
  }
  if (step === "closed") {
    return <Button onClick={() => setStep(Date.now() - reply.at > TOO_OLD_MS ? "old" : "agree")}>{t("ownVoice")}</Button>;
  }
  return (
    <Card aria-label={t("ownVoice")} className="flex flex-col gap-4">
      <h2 className="font-serif text-[1.75rem] leading-tight wrap-anywhere">{t("ownVoice")}</h2>
      {problem && <Problem>{problem}</Problem>}
      {step === "old" && (
        <>
          <p>{t("ownVoiceOld")}</p>
          <Button look="main" onClick={onRemake}>{t("makeReply")}</Button>
        </>
      )}
      {step === "agree" && (
        <>
          <label className="flex min-h-13 cursor-pointer items-center gap-3">
            <input type="checkbox" className="size-6 shrink-0 accent-accent" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
            <span>{t("ownVoiceAgree")}</span>
          </label>
          <Button look="main" disabled={!agreed || working !== null} onClick={() => { setProblem(""); void nextSentence(); }}>
            {working ? <Spinner /> : null}{t("goOn")}
          </Button>
        </>
      )}
      {step === "read" && sentence && (
        <>
          <p>{t("ownVoiceRead")}</p>
          <blockquote className={quoteStyle} lang={sentence.language.slice(0, 2)}>{sentence.text}</blockquote>
          <p className="text-soft">{t("ownVoiceSafe")}</p>
          {working ? (
            <p role="status" className="flex items-center gap-2"><Spinner />{working === "voice" ? t("ownVoiceMaking") : askerText(language).micOpening}</p>
          ) : (
            <TapToSpeak
              key={sentence.code}
              language={language}
              prompt={t("ownVoiceTap")}
              disabled={false}
              maxMs={MAX_MS}
              onBusy={setSpeaking}
              onProblem={setProblem}
              onAudio={make}
            />
          )}
        </>
      )}
      <Button look="quiet" disabled={working === "voice" || speaking} onClick={() => { setProblem(""); setStep("closed"); }}>{t("cancel")}</Button>
    </Card>
  );
}
