"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, get, post } from "@/lib/api";
import { indianPhone, isAgreed, readCallRequest, rupees, type CallField, type CallRequest, type CallView } from "@/lib/calls";
import { dayAndTime } from "@/lib/indiaTime";
import { findMyName, saveMyName } from "@/lib/myName";
import { splitDate } from "@/lib/shownTask";
import { changeTask, readTasks } from "@/lib/taskStore";
import { addCallResult, canCall, topicOf, type SavedTask, type TaskCall } from "@/lib/tasks";
import { ArrowLeftIcon, Spinner } from "./icons";
import { Button, Card, Problem, RoundIcon, SafeNote, buttonStyles, fieldStyle } from "./ui";

const ASK_EVERY_MS = 4_000;
const ASK_FOR_MS = 5 * 60 * 1000;

type Form = Record<CallField, string>;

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

function CallForm({ start, onReady, onCancel }: { start: Form; onReady: (form: Form) => void; onCancel: () => void }) {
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
      <p className="rounded-box bg-page px-4 py-3">Test version: Nirvah only calls numbers that agreed to take part.</p>
      {FIELDS.map(({ field, label, hint, input }) => {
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

function Preview({ request, pretend, onStarted, onChange }: {
  request: CallRequest;
  pretend: boolean;
  onStarted: (id: string) => void;
  onChange: () => void;
}) {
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
      {pretend && <p className="font-medium">This copy of Nirvah only pretends. No phone will ring.</p>}
      {problem && <Problem>{problem}</Problem>}
      <Button look="main" disabled={starting} onClick={callNow}>
        {starting ? <><Spinner />Starting…</> : <><PhoneIcon />Call now</>}
      </Button>
      <Button disabled={starting} onClick={onChange}><ArrowLeftIcon />Change</Button>
    </div>
  );
}

type Ended = Pick<TaskCall, "status" | "result" | "contactName" | "maxPrice">;

/** What the call came to, in a sentence. A yes means they agreed. Nothing here says that the work is done. */
function endingOf({ status, result, contactName, maxPrice }: Ended): { kind: "yes" | "no" | "decide" | "again"; title: string; more: string } {
  if (status === "no_answer" || status === "busy") return { kind: "again", title: "They didn't pick up.", more: "" };
  if (status !== "finished" || !result) return { kind: "again", title: "The call didn't go through.", more: "" };
  const { outcome, agreedTime, price, note } = result;
  if (isAgreed(result, maxPrice)) return { kind: "yes", title: `${contactName} said yes. ${agreedTime}, ${price}.`, more: note };
  if (outcome === "no") return { kind: "no", title: `${contactName} can't do this one.`, more: note };
  const time = agreedTime && `The time they gave: ${agreedTime}.`;
  return { kind: "decide", title: `${price ? `They asked for ${price}.` : "Nothing is agreed yet."} You decide.`, more: [time, note].filter(Boolean).join(" ") };
}

function DialLink({ phone }: { phone: string }) {
  return <a className={buttonStyles.main} href={`tel:${indianPhone(phone) ?? ""}`}><PhoneIcon />Call them yourself</a>;
}

/** How a call ended, and what to do next. onAgain is missing when the task no longer needs a call. */
function Ending({ call, onAgain, onClose }: { call: TaskCall; onAgain?: (someoneElse: boolean) => void; onClose: () => void }) {
  const { kind, title, more } = endingOf(call);
  const other = (look: "main" | "second") => onAgain && <Button look={look} onClick={() => onAgain(true)}>Try someone else</Button>;
  return (
    <div className="flex flex-col gap-4">
      <StepTitle>{title}</StepTitle>
      {more && <p className="wrap-anywhere">{more}</p>}
      {kind === "yes" && <p className="text-soft">They agreed on the phone. The work isn&apos;t done yet, and nothing has been paid.</p>}
      {(kind === "decide" || (kind === "yes" && call.result?.needsUser)) && <DialLink phone={call.phone} />}
      {kind === "decide" && other("second")}
      {kind === "no" && other("main")}
      {kind === "again" && onAgain && <Button look="main" onClick={() => onAgain(false)}><PhoneIcon />Call again</Button>}
      {kind === "again" && other("second")}
      {kind !== "yes" && <Button look="quiet" onClick={onClose}>Close</Button>}
    </div>
  );
}

const EXAMPLE: Ended = {
  status: "finished", contactName: "Ramesh", maxPrice: 500,
  result: { outcome: "yes", agreedTime: "Tuesday 11 AM", price: "₹300", note: "", needsUser: false },
};

/** A finished call that never happened. It asks our server nothing and changes no task. */
function Example({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="rounded-box bg-warn-soft px-4 py-3 font-medium text-warn">Example. Nobody was called.</p>
      <StepTitle>{endingOf(EXAMPLE).title}</StepTitle>
      <p>You asked Nirvah to call Ramesh, a plumber, about the kitchen tap. It said it is an AI assistant, asked if Tuesday at 11 works, and asked what it costs.</p>
      <p>Ramesh asked for ₹300. Your highest price was ₹500, so it said yes for you.</p>
      <p className="text-soft">They agreed on the phone. The work isn&apos;t done yet, and nothing has been paid.</p>
      <Button onClick={onClose}><ArrowLeftIcon />Back</Button>
    </div>
  );
}

/** Asks our own server how the call is going, until it has ended. Never starts a call. */
function useAnswer(taskId: string, call: TaskCall | undefined): boolean {
  const [lostId, setLostId] = useState("");
  const calling = call?.status === "calling" ? call.id : null;
  useEffect(() => {
    if (!calling) return;
    let timer: ReturnType<typeof setTimeout>;
    let left = false;
    async function ask() {
      let gone = false;
      const view = await get<CallView>(`/api/calls/${calling}`).catch((error: unknown) => {
        gone = error instanceof ApiError && error.status === 404;
        return null; // no connection for a moment: the next one may work
      });
      // Read again, because another tab may have changed the task.
      const current = readTasks().find(({ id }) => id === taskId)?.call;
      if (left || !current || current.id !== calling) return;
      if (view && view.status !== "calling") {
        changeTask(taskId, (task) => addCallResult(task, { ...current, status: view.status, result: view.result }));
      } else if (gone || Date.now() - Date.parse(current.startedAt) > ASK_FOR_MS) {
        setLostId(current.id);
      } else {
        timer = setTimeout(ask, ASK_EVERY_MS);
      }
    }
    timer = setTimeout(ask, 0);
    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, [calling, taskId]);
  return calling !== null && lostId === calling;
}

// "Medical shop" may be called. Riya, who only helps, may not.
const SERVICE =
  /\b(shop|store|dukaan|dukan|medical|chemist|pharmacy|clinic|hospital|lab|plumber|electrician|carpenter|mechanic|painter|tailor|darzi|salon|parlour|laundry|dhobi|garage|service|centre|center|office|bakery|sweets|caterer|restaurant|hotel|travels|\w*wal[ae])\b/i;

function startForm(task: SavedTask, ownerName: string): Form {
  const { call } = task;
  const service = task.steps.find(({ to, phone, state }) => phone && (state === "draft" || state === "approved") && SERVICE.test(to));
  const topic = topicOf(task);
  const later = task.promisedAt && Date.parse(task.promisedAt) > Date.now();
  return {
    ownerName,
    contactName: call?.contactName ?? service?.to ?? "",
    phone: call?.phone ?? service?.phone ?? "",
    task: call?.asked.task ?? splitDate(topic)?.what ?? topic,
    area: call?.asked.area ?? "",
    preferredTime: call?.asked.preferredTime ?? (later ? dayAndTime(task.promisedAt!).replace("\u00a0", " ") : ""),
    maxPrice: call ? String(call.maxPrice) : "",
  };
}

/** An AI assistant phones an outside service person, such as a plumber or a shop, and the answer goes into the task. */
export function CallForMe({ task }: { task: SavedTask }) {
  const { call } = task;
  const allowed = canCall(task);
  const [server, setServer] = useState<{ ready: boolean; pretend: boolean } | null>(null);
  const [step, setStep] = useState<"closed" | "example" | "form" | "preview">("closed");
  const [form, setForm] = useState<Form | null>(null);
  const lost = useAnswer(task.id, call);

  useEffect(() => {
    if (!allowed) return;
    let left = false;
    // Without an answer the button stays away.
    get<{ ready: boolean; pretend: boolean }>("/api/calls").then((answer) => { if (!left) setServer(answer); }, () => {});
    return () => { left = true; };
  }, [allowed]);

  const forget = () => changeTask(task.id, (current) => (current.call?.id === call?.id ? { ...current, call: undefined } : current));

  async function open(next: "form" | "preview", someoneElse = false) {
    const start = startForm(task, await findMyName());
    setForm(someoneElse ? { ...start, contactName: "", phone: "" } : start);
    setStep(next);
    if (call) forget();
  }

  if (call?.status === "calling") {
    return (
      <Card>
        {lost ? (
          <div className="flex flex-col gap-4">
            <StepTitle>We haven&apos;t heard how it went.</StepTitle>
            <p>{call.contactName} may have been called. Ask them before you start another call.</p>
            <DialLink phone={call.phone} />
            <Button onClick={() => { setStep("closed"); forget(); }}>Close</Button>
          </div>
        ) : (
          <div className="flex flex-col gap-4 text-center">
            <RoundIcon look="strong"><PhoneIcon /></RoundIcon>
            <StepTitle>Calling {call.contactName}…</StepTitle>
            <p className="flex items-center justify-center gap-2"><Spinner />Waiting for the answer</p>
            <p>An AI assistant is making the call. This usually takes a minute or two.</p>
            <p className="text-soft">You can leave this page. The answer will be here when you come back.</p>
          </div>
        )}
      </Card>
    );
  }

  if (call) {
    return (
      <Card>
        <Ending
          key={call.id}
          call={call}
          onAgain={allowed && server?.ready ? (someoneElse) => open(someoneElse ? "form" : "preview", someoneElse) : undefined}
          onClose={() => { setStep("closed"); forget(); }}
        />
      </Card>
    );
  }

  if (!allowed || !server?.ready) return null;

  if (step === "closed") {
    return (
      <Card className="flex flex-col gap-3">
        <Button onClick={() => open("form")}><PhoneIcon />Call for me</Button>
        <p className="text-soft">An AI assistant phones a plumber, a shop or another service for you.</p>
        <Button look="quiet" onClick={() => setStep("example")}>See an example</Button>
      </Card>
    );
  }
  if (step === "example") return <Card><Example onClose={() => setStep("closed")} /></Card>;
  if (!form) return null;

  const read = readCallRequest(form);
  return (
    <Card>
      {step === "preview" && "request" in read ? (
        <Preview
          request={read.request}
          pretend={server.pretend}
          onChange={() => setStep("form")}
          onStarted={(id) => {
            const { contactName, phone, maxPrice, task: what, area, preferredTime, ownerName } = read.request;
            saveMyName(ownerName);
            const started: TaskCall = {
              id, contactName, phone, maxPrice, startedAt: new Date().toISOString(), status: "calling", result: null,
              asked: { task: what, area, preferredTime },
            };
            setStep("closed");
            changeTask(task.id, (current) => ({ ...current, call: started }));
          }}
        />
      ) : (
        <CallForm
          start={form}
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
