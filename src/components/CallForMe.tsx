"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, get, post } from "@/lib/api";
import { parsed, readStored, useStored, writeStored } from "@/lib/browserStore";
import { indianPhone, readCallRequest, rupees, type CallField, type CallRequest, type CallResult, type CallView } from "@/lib/calls";
import { ArrowLeftIcon, Spinner } from "./icons";
import { Button, Card, Problem, RoundIcon, SafeNote, buttonStyles, fieldStyle } from "./ui";

const ASK_EVERY_MS = 4_000;
const ASK_FOR_MS = 5 * 60 * 1000;

type Form = Record<CallField, string>;

/** A call that was started from this phone. It stays here, so leaving the page does not lose it. */
interface StartedCall {
  id: string;
  form: Form;
  startedAt: number;
  view: CallView | null;  // how it ended
  lost?: boolean;         // 5 minutes without a result
}

const FIELDS: { field: CallField; label: string; hint?: string; input: React.ComponentProps<"input"> }[] = [
  { field: "ownerName", label: "Your first name", input: { autoComplete: "given-name" } },
  { field: "contactName", label: "Who should Nirvah call?", input: { placeholder: "Ramesh" } },
  { field: "phone", label: "Their phone number", input: { type: "tel", inputMode: "tel", placeholder: "98000 00000" } },
  { field: "task", label: "What do you need?", input: { placeholder: "Fix the kitchen tap" } },
  { field: "area", label: "Your area", hint: "Only the area, never your full address.", input: { placeholder: "Indiranagar" } },
  { field: "preferredTime", label: "A time that suits you", input: { placeholder: "Sunday, 11 AM" } },
  { field: "maxPrice", label: "The highest price, in rupees", hint: "The caller won't tell them this.", input: { inputMode: "numeric", placeholder: "500" } },
];

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-[1.375rem] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7.5 3.5h-3a1 1 0 0 0-1 1.1C4.2 13 11 19.8 19.4 20.5a1 1 0 0 0 1.1-1v-3l-4.5-2-2 2.25A13 13 0 0 1 7.25 10L9.5 8z" />
    </svg>
  );
}

/** The heading of a step. It takes the focus, so a screen reader says that the step has changed. */
function StepTitle({ children }: { children: React.ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return <h2 ref={heading} tabIndex={-1} className="font-serif text-[1.75rem] leading-tight wrap-anywhere outline-none!">{children}</h2>;
}

function CallForm({ start, askOwner, onReady, onCancel }: { start: Form; askOwner: boolean; onReady: (form: Form) => void; onCancel: () => void }) {
  const [form, setForm] = useState(start);
  const [problems, setProblems] = useState<Partial<Record<CallField, string>>>({});
  const element = useRef<HTMLFormElement>(null);

  return (
    <form
      ref={element}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const read = readCallRequest(form);
        if ("request" in read) return onReady(form);
        setProblems(read.problems);
        const first = FIELDS.find(({ field }) => read.problems[field]);
        element.current?.querySelector<HTMLInputElement>(`[name="${first?.field}"]`)?.focus();
      }}
    >
      <StepTitle>Call for me</StepTitle>
      {FIELDS.filter(({ field }) => field !== "ownerName" || askOwner).map(({ field, label, hint, input }) => {
        const about = [hint && `call-${field}-hint`, problems[field] && `call-${field}-problem`].filter(Boolean).join(" ");
        return (
          <div key={field} className="flex flex-col gap-1">
            <label htmlFor={`call-${field}`} className="font-medium">{label}</label>
            {hint && <p id={`call-${field}-hint`} className="text-soft">{hint}</p>}
            <input
              autoComplete="off"
              {...input}
              id={`call-${field}`}
              name={field}
              className={fieldStyle}
              value={form[field]}
              aria-required
              aria-invalid={Boolean(problems[field])}
              aria-describedby={about || undefined}
              onChange={(event) => {
                setForm({ ...form, [field]: event.target.value });
                setProblems({ ...problems, [field]: undefined });
              }}
            />
            {problems[field] && <Problem id={`call-${field}-problem`}>{problems[field]}</Problem>}
          </div>
        );
      })}
      <div className="flex flex-wrap gap-3">
        <Button className="grow" onClick={onCancel}>Cancel</Button>
        <Button type="submit" look="main" className="w-auto! grow">Next</Button>
      </div>
    </form>
  );
}

function Preview({ request, onStarted, onChange }: { request: CallRequest; onStarted: (id: string) => void; onChange: () => void }) {
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState("");
  const pressed = useRef(false); // two quick taps come before the button is drawn as off
  const { contactName, task, area, preferredTime, maxPrice } = request;

  async function callNow() {
    if (pressed.current) return;
    pressed.current = true;
    setStarting(true);
    setProblem("");
    try {
      onStarted((await post<{ id: string }>("/api/calls", request)).id);
    } catch (error) {
      // Only an answer from our server means that nobody was called.
      setProblem(error instanceof ApiError && error.message
        ? error.message
        : "We can't tell if the call started. Wait a few minutes before you try again, so nobody is called twice.");
      pressed.current = false;
      setStarting(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <StepTitle>Check the call</StepTitle>
      <div className="flex flex-col gap-3 wrap-anywhere">
        <p>Nirvah will call <b className="font-medium">{contactName}</b> and say it is an AI assistant calling for you.</p>
        <p>It will ask about this: <b className="font-medium">{task}</b>, in <b className="font-medium">{area}</b>.</p>
        <p>It will ask if this time works: <b className="font-medium">{preferredTime}</b>. Then it will ask what it costs.</p>
      </div>
      <SafeNote>It won&apos;t agree to more than {rupees(maxPrice)}. It won&apos;t pay or share your address.</SafeNote>
      <p className="text-soft">Sarvam makes the call. Nirvah doesn&apos;t record it, and our server doesn&apos;t keep the number.</p>
      {problem && <Problem>{problem}</Problem>}
      <Button look="main" disabled={starting} onClick={callNow}>
        {starting ? <><Spinner />Starting…</> : <><PhoneIcon />Call now</>}
      </Button>
      <Button disabled={starting} onClick={onChange}><ArrowLeftIcon />Change</Button>
    </div>
  );
}

/** What the call came to, in a sentence. A yes means they agreed. Nothing here says that the work is done. */
function endingOf({ status, result }: CallView, name: string): { title: string; more: string; decide: boolean } {
  if (status === "no_answer" || status === "busy") return { title: "They didn't pick up.", more: "", decide: false };
  if (status !== "finished" || !result) return { title: "The call didn't go through.", more: "", decide: false };
  const { outcome, agreedTime, price, note } = result;
  if (result.needsUser || outcome === "unclear") {
    const time = agreedTime && `The time they gave: ${agreedTime}.`;
    return { title: price ? `They asked for ${price}.` : "Nothing is agreed yet.", more: [time, note].filter(Boolean).join(" "), decide: true };
  }
  return outcome === "yes"
    ? { title: `${name} said yes. ${[agreedTime, price].filter(Boolean).join(", ")}.`, more: note, decide: false }
    : { title: `${name} can't do this one.`, more: note, decide: false };
}

function Ending({ call, onAgain, onOther, onClose }: { call: StartedCall; onAgain: () => void; onOther: () => void; onClose: () => void }) {
  const { contactName, phone } = call.form;
  const dial = (
    <a className={buttonStyles.main} href={`tel:${indianPhone(phone) ?? ""}`}><PhoneIcon />Call them yourself</a>
  );
  if (!call.view) {
    return (
      <div className="flex flex-col gap-4">
        <StepTitle>We haven&apos;t heard how it went.</StepTitle>
        <p>{contactName} may have been called. Ask them before you start another call.</p>
        {dial}
        <Button onClick={onClose}>Close</Button>
      </div>
    );
  }
  const { title, more, decide } = endingOf(call.view, contactName);
  const yes = call.view.result?.outcome === "yes" && !decide;
  const no = call.view.result?.outcome === "no" && !decide;
  return (
    <div className="flex flex-col gap-4">
      <StepTitle>{title}{decide && " You decide."}</StepTitle>
      {more && <p className="wrap-anywhere">{more}</p>}
      {yes && <p className="text-soft">They agreed on the phone. Nothing has been paid.</p>}
      {decide && <>{dial}<Button onClick={onOther}>Try someone else</Button></>}
      {no && <Button look="main" onClick={onOther}>Try someone else</Button>}
      {!yes && !no && !decide && <><Button look="main" onClick={onAgain}><PhoneIcon />Call again</Button><Button onClick={onOther}>Try someone else</Button></>}
      <Button look={yes ? "second" : "quiet"} onClick={onClose}>Close</Button>
    </div>
  );
}

/**
 * An AI assistant phones an outside service person, such as a plumber or a shop, and tells the user what they said.
 * Put it on a task that is not sensitive, with key={task.id}. onResult runs once for each call that was answered.
 */
export function CallForMe({
  ownerName,
  task,
  contactName = "",
  phone = "",
  preferredTime = "",
  onResult,
}: {
  ownerName: string;
  task: string;
  contactName?: string;
  phone?: string;
  preferredTime?: string;
  onResult: (result: CallResult) => void;
}) {
  const storageKey = `nirvah.call.v1:${task}`;
  const call = parsed<StartedCall>(useStored("local", storageKey));
  const [step, setStep] = useState<"closed" | "form" | "preview">("closed");
  const [form, setForm] = useState<Form>({ ownerName, contactName, phone, task, area: "", preferredTime, maxPrice: "" });
  const report = useRef(onResult);
  useEffect(() => { report.current = onResult; });

  const calling = call && !call.view && !call.lost ? call.id : null;
  useEffect(() => {
    if (!calling) return;
    let timer: ReturnType<typeof setTimeout>;
    let left = false;
    const saved = () => parsed<StartedCall>(readStored("local", storageKey));
    const change = (part: Partial<StartedCall>) => {
      const current = saved();
      if (current?.id === calling) writeStored("local", storageKey, JSON.stringify({ ...current, ...part }));
    };
    async function ask() {
      let gone = false;
      const view = await get<CallView>(`/api/calls/${calling}`).catch((error: unknown) => {
        gone = error instanceof ApiError && error.status === 404;
        return null; // no connection for a moment: the next one may work
      });
      const current = saved();
      // Another tab may have shown the result already.
      if (left || current?.id !== calling || current.view) return;
      if (view && view.status !== "calling") {
        change({ view });
        if (view.result) report.current(view.result);
      } else if (gone || Date.now() - current.startedAt > ASK_FOR_MS) {
        change({ lost: true });
      } else {
        timer = setTimeout(ask, ASK_EVERY_MS);
      }
    }
    timer = setTimeout(ask, 0);
    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, [calling, storageKey]);

  function leave(next: typeof step, change: Partial<Form> = {}) {
    if (call) setForm({ ...call.form, ...change });
    writeStored("local", storageKey, null);
    setStep(next);
  }

  if (call) {
    return (
      <Card>
        {calling ? (
          <div className="flex flex-col gap-4 text-center">
            <RoundIcon look="strong"><PhoneIcon /></RoundIcon>
            <StepTitle>Calling {call.form.contactName}…</StepTitle>
            <p className="flex items-center justify-center gap-2"><Spinner />Waiting for the answer</p>
            <p>An AI assistant is making the call. This usually takes a minute or two.</p>
            <p className="text-soft">You can leave this page. The answer will be here when you come back.</p>
          </div>
        ) : (
          <Ending
            key={call.id}
            call={call}
            onAgain={() => leave("preview")}
            onOther={() => leave("form", { contactName: "", phone: "" })}
            onClose={() => leave("closed")}
          />
        )}
      </Card>
    );
  }

  if (step === "closed") {
    return (
      <Card className="flex flex-col gap-3">
        <Button onClick={() => setStep("form")}><PhoneIcon />Call for me</Button>
        <p className="text-soft">An AI assistant phones a plumber, a shop or another service for you.</p>
      </Card>
    );
  }

  const read = readCallRequest(form);
  return (
    <Card>
      {step === "preview" && "request" in read ? (
        <Preview
          request={read.request}
          onChange={() => setStep("form")}
          onStarted={(id) => {
            const started: StartedCall = { id, form, startedAt: Date.now(), view: null };
            writeStored("local", storageKey, JSON.stringify(started));
          }}
        />
      ) : (
        <CallForm
          start={form}
          askOwner={!ownerName}
          onCancel={() => setStep("closed")}
          onReady={(ready) => {
            setForm(ready);
            setStep("preview");
          }}
        />
      )}
    </Card>
  );
}
