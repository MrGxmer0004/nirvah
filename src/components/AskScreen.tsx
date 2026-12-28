"use client";

import { useEffect, useRef, useState } from "react";
import { post, problemText } from "@/lib/api";
import { NO_ANSWERS, whatIsMissing, withAnswers, type Answers, type Missing } from "@/lib/clarify";
import { fromIndia, inDays } from "@/lib/indiaTime";
import { addWords } from "@/lib/recording";
import { shrinkPhoto } from "@/lib/shrinkPhoto";
import type { Understood } from "@/lib/types";
import { OwnIdea, WhatToDo, WhoAsked } from "./Questions";
import type { Suggestion } from "./SuggestedTime";
import { TapToSpeak } from "./TapToSpeak";
import { ArrowRightIcon, CameraIcon, Spinner } from "./icons";
import { Button, Problem, fieldStyle, titleStyle } from "./ui";

const MAX_LENGTH = 1000;
const MAX_NAME = 40;
const MAX_PHOTO_LENGTH = 900; // leaves room for who asked

const STARTERS = ["Mummy asked me to ", "My friend needs "];

/** The one thing that is asked for now, with everything known so far. */
interface Asking { missing: Missing; understood: Understood; answers: Answers; own?: Suggestion }

/** The user's words, kept in the box, together with their answers. */
const recapOf = (text: string, photo: boolean, answers: Answers) =>
  photo ? `${answers.askedBy.trim()} asked me: ${withAnswers(text, { ...answers, askedBy: "" })}` : withAnswers(text, answers);

export function AskScreen({
  big,
  text,
  onText: setText,
  onUnderstood,
}: {
  /** The first thing on the page, or a box opened further down it. */
  big: boolean;
  text: string;
  onText: (change: (current: string) => string) => void;
  onUnderstood: (transcript: string, understood: Understood) => void;
}) {
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState("");
  const [inputProblem, setInputProblem] = useState(""); // from the microphone or the photo
  const [reading, setReading] = useState(false);
  // Set once a photo has been read. It shows what was asked, but not who asked.
  const [fromPhoto, setFromPhoto] = useState<{ cut: boolean } | null>(null);
  const [askedBy, setAskedBy] = useState("");
  const photo = useRef<HTMLInputElement>(null);
  const [speaking, setSpeaking] = useState(false);
  const busy = working || reading;
  const ready = text.trim() !== "" && (!fromPhoto || askedBy.trim() !== "");
  const [asking, setAsking] = useState<Asking | null>(null);

  // A starter never replaces the user's own words.
  const canStart = !fromPhoto && !asking && (text.trim() === "" || STARTERS.includes(text));

  /** Fills the box, with the cursor where the user goes on. */
  function start(starter: string) {
    setText(() => starter);
    const box = document.getElementById("recap") as HTMLTextAreaElement | null;
    box?.focus();
    requestAnimationFrame(() => box?.setSelectionRange(starter.length, starter.length));
  }

  const Heading = big ? "h1" : "h2";
  const heading = useRef<HTMLHeadingElement>(null);
  const openedLater = useRef(!big);
  useEffect(() => {
    if (!openedLater.current) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView();
  }, []);

  async function submit(answers: Answers = { ...NO_ANSWERS, askedBy: fromPhoto ? askedBy : "" }) {
    if (!ready || busy || speaking) return;
    const transcript = recapOf(text, fromPhoto !== null, answers);
    setWorking(true);
    setProblem("");
    setInputProblem("");
    try {
      const { mentioned, ...found } = await post<Understood>("/api/understand", { transcript, askedBy: answers.askedBy });
      // What the user typed as the task is a task, whatever the model makes of it.
      const understood = { ...found, summary: found.summary || answers.task };
      const missing = whatIsMissing(transcript, understood);
      if (!missing) onUnderstood(transcript, understood);
      else if (missing === "own") await askOwn(understood);
      else setAsking({ missing, understood: { ...understood, mentioned }, answers });
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setWorking(false);
    }
  }

  function answerWho(name: string) {
    if (!asking) return;
    const answers = { ...asking.answers, askedBy: name };
    // Nothing new can be worked out until the user has said what it is about.
    const known = asking.understood.summary !== "" || !asking.understood.hasRequest;
    if (known) submit(answers);
    else setAsking({ ...asking, missing: "task", answers });
  }

  /** The user's own idea: no task, but a time for their calendar. */
  async function askOwn(understood: Understood) {
    setWorking(true);
    const now = Date.now();
    const own = await post<Omit<Suggestion, "now">>("/api/suggest-time", { summary: understood.summary || text.trim(), dueSpoken: understood.dueSpoken })
      .catch(() => ({ at: fromIndia(`${inDays(1, now)}T18:00`), reason: "" }));
    setAsking({ missing: "own", understood, answers: NO_ANSWERS, own: { ...own, now } });
    setWorking(false);
  }

  async function read(chosen: File) {
    setReading(true);
    setInputProblem("");
    setProblem("");
    setAsking(null);
    try {
      const form = new FormData();
      form.append("file", await shrinkPhoto(chosen));
      const { text: found } = await post<{ text: string }>("/api/read-photo", form);
      const all = text.trim() ? `${text.trim()}\n${found}` : found;
      setText(() => all.slice(0, MAX_PHOTO_LENGTH));
      setFromPhoto({ cut: all.length > MAX_PHOTO_LENGTH });
    } catch (error) {
      // These say what to do next, so they need no "Try again" in front.
      setInputProblem((error instanceof Error && error.message) || problemText(error));
    } finally {
      setReading(false);
    }
  }

  const who = asking?.missing === "asker";
  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!asking) submit();
        }}
      >
        <div className="flex flex-col gap-2">
          <Heading ref={heading} tabIndex={-1} className={`scroll-mt-6 outline-none! ${big ? titleStyle : "font-serif text-[1.75rem] leading-tight"}`}>
            <label htmlFor="recap">
              Did someone <em className="whitespace-nowrap text-accent">ask you</em> for something?
            </label>
          </Heading>
          <p className="text-soft">Tell Nirvah once. It helps you get it done and reply to them.</p>
        </div>
        <textarea
          id="recap"
          className={`${fieldStyle} resize-none ${fromPhoto ? "field-sizing-content max-h-96 min-h-56" : "min-h-32"}`}
          placeholder="Mummy asked me to collect her glasses from the shop by Saturday, 6 PM"
          aria-describedby={fromPhoto ? undefined : "recap-how"}
          value={text}
          maxLength={fromPhoto ? MAX_PHOTO_LENGTH : MAX_LENGTH}
          disabled={busy}
          onChange={(event) => {
            const typed = event.target.value;
            setText(() => typed);
            setAsking(null);
          }}
        />
        {!fromPhoto && <p id="recap-how" className="-mt-2 text-soft">Who asked, what they need, by when</p>}
        {canStart && (
          <div className="flex flex-wrap gap-3">
            {STARTERS.map((starter) => <Button key={starter} className="grow px-3!" disabled={busy} onClick={() => start(starter)}>{starter.trim()}…</Button>)}
          </div>
        )}
        {fromPhoto && (
          <p role="status" className="text-soft">
            {fromPhoto.cut ? "The photo had more words than fit here. Keep only what they asked for." : "This is what the photo says. Fix anything that is wrong."}
          </p>
        )}
        {/* While a question is open, only the user's words stay above it. */}
        {!asking && (
          <>
            <TapToSpeak
              disabled={busy}
              onBusy={setSpeaking}
              onProblem={setInputProblem}
              onText={(spoken) => setText((typed) => addWords(typed, spoken, fromPhoto ? MAX_PHOTO_LENGTH : MAX_LENGTH))}
            />
            <input
              ref={photo}
              type="file"
              accept="image/jpeg,image/png"
              className="hidden"
              aria-hidden="true"
              tabIndex={-1}
              onChange={(event) => {
                const chosen = event.target.files?.[0];
                event.target.value = ""; // so the same photo can be picked again
                if (chosen) read(chosen);
              }}
            />
            <Button className="w-full" disabled={busy || speaking} aria-live="polite" onClick={() => photo.current?.click()}>
              {reading ? <><Spinner />Reading your photo…</> : <><CameraIcon />{fromPhoto ? "Add another photo" : "Add a photo"}</>}
            </Button>
            {reading && <p className="text-center text-soft">This can take half a minute.</p>}
            <p className="text-soft">
              Sarvam may keep photos for 45 days. Don&apos;t add IDs, bank papers or prescriptions.
            </p>
            {inputProblem && (
              <div className="flex flex-col gap-3">
                <Problem>{inputProblem}</Problem>
                <Button onClick={() => document.getElementById("recap")?.focus()}>Type it instead</Button>
              </div>
            )}
            {fromPhoto && (
              <label className="fade-in flex flex-col gap-2">
                <span className="font-serif text-[1.75rem] leading-tight">Who asked you?</span>
                <input
                  className={fieldStyle}
                  placeholder="Mummy, Rohan, Class teacher"
                  value={askedBy}
                  maxLength={MAX_NAME}
                  disabled={busy}
                  onChange={(event) => setAskedBy(event.target.value)}
                />
              </label>
            )}
            {problem && <Problem>{problem}</Problem>}
            <Button type="submit" look="main" disabled={busy || speaking || !ready}>
              {working ? <><Spinner />Working it out…</> : <>Continue<ArrowRightIcon /></>}
            </Button>
          </>
        )}
      </form>
      {asking && problem && <Problem>{problem}</Problem>}
      {who && (
        <WhoAsked mentioned={asking.understood.mentioned ?? []} working={working} onAnswer={answerWho} onNobody={() => askOwn(asking.understood)} />
      )}
      {asking?.missing === "task" && <WhatToDo working={working} onAnswer={(task) => submit({ ...asking.answers, task })} />}
      {asking?.own && <OwnIdea summary={asking.understood.summary || text.trim()} suggestion={asking.own} onAsked={() => setAsking({ ...asking, missing: "asker", own: undefined })} />}
      {asking?.missing === "nothing" && (
        <>
          <p role="status" className="rounded-box bg-good-soft px-4 py-3 text-good">Nothing to do. Enjoy your evening.</p>
          <Button onClick={() => setAsking({ ...asking, missing: "asker" })}>Someone did ask me</Button>
        </>
      )}
    </div>
  );
}
