"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, get, post } from "@/lib/api";
import { indianPhone, isAgreed, readCallRequest, rupees, type CallField, type CallRequest, type CallView } from "@/lib/calls";
import { dayAndTime } from "@/lib/indiaTime";
import { useText, type AppText } from "@/lib/language";
import { findMyName, saveMyName } from "@/lib/myName";
import { splitDate } from "@/lib/shownTask";
import { changeTask, readTasks } from "@/lib/taskStore";
import { addCallResult, canCall, topicOf, type SavedTask, type TaskCall } from "@/lib/tasks";
import type { LineKey } from "@/lib/words/en";
import { ArrowLeftIcon, Spinner } from "./icons";
import { Button, Card, Problem, RoundIcon, SafeNote, buttonStyles, fieldStyle } from "./ui";

const ASK_EVERY_MS = 4_000;
const ASK_FOR_MS = 5 * 60 * 1000;

type Form = Record<CallField, string>;

/** What a judge gives with a call. It stays in this component's memory and is never saved. */
interface Judge { code: string; agreed: boolean }
const NO_JUDGE: Judge = { code: "", agreed: false };

const FIELDS: { field: CallField; label: LineKey; hint?: LineKey; example?: LineKey; input: React.ComponentProps<"input"> }[] = [
  { field: "ownerName", label: "callOwner", input: { autoComplete: "given-name" } },
  { field: "contactName", label: "callWho", input: { placeholder: "Ramesh" } },
  { field: "phone", label: "callPhone", input: { type: "tel", inputMode: "tel", placeholder: "98000 00000" } },
  { field: "task", label: "callTask", example: "callTaskExample", input: {} },
  { field: "area", label: "callArea", hint: "callAreaHint", input: { placeholder: "Indiranagar" } },
  { field: "preferredTime", label: "callTime", example: "callTimeExample", input: {} },
  { field: "maxPrice", label: "callMax", hint: "callMaxHint", input: { inputMode: "numeric", placeholder: "500" } },
];

/** What is wrong with a field. readCallRequest() says it in English, as our server does. */
function fieldProblem({ t, known }: AppText, sentence: string): string {
  const [, max] = sentence.match(/^Keep this under (\d+) letters\.$/) ?? [];
  return max ? t("callTooLong", { max }) : known(sentence);
}

/** A line with what the user wrote in bold. */
function Bold({ line, values }: { line: LineKey; values: Record<string, string> }) {
  const { t } = useText();
  return (
    <p>
      {t(line).split(/(\{\w+\})/).map((part, i) => {
        const value = values[part.slice(1, -1)];
        return i % 2 && value ? <b key={i} className="font-medium">{value}</b> : part;
      })}
    </p>
  );
}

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

function CallForm({ start, startJudge, needsCode, onReady, onCancel }: {
  start: Form;
  startJudge: Judge;
  needsCode: boolean;
  onReady: (form: Form, judge: Judge) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState(start);
  const [judge, setJudge] = useState(startJudge);
  const [tried, setTried] = useState(false);
  const [problems, setProblems] = useState<Partial<Record<CallField, string>>>({});
  const element = useRef<HTMLFormElement>(null);
  const text = useText();
  const { t } = text;

  return (
    <form
      ref={element}
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const read = readCallRequest(form);
        const wrong = "request" in read ? {} : read.problems;
        const noCode = needsCode && !judge.code.trim();
        const first = noCode ? "code" : FIELDS.find(({ field }) => wrong[field])?.field ?? (needsCode && !judge.agreed ? "agreed" : null);
        if (first === null) return onReady(form, judge);
        setProblems(wrong);
        setTried(true);
        element.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
      }}
    >
      <StepTitle>{t("callForMe")}</StepTitle>
      <p className="rounded-box bg-page px-4 py-3">{t(needsCode ? "callJudges" : "callTestVersion")}</p>
      {needsCode && (
        <div className="flex flex-col gap-1">
          <label htmlFor="call-code" className="font-medium">{t("callCode")}</label>
          {/* Not a password field, because the browser would offer to save it. */}
          <input
            id="call-code"
            name="code"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className={fieldStyle}
            value={judge.code}
            aria-required
            aria-invalid={tried && !judge.code.trim()}
            aria-describedby={tried && !judge.code.trim() ? "call-code-problem" : undefined}
            onChange={(event) => setJudge({ ...judge, code: event.target.value })}
          />
          {tried && !judge.code.trim() && <Problem id="call-code-problem">{t("writeCode")}</Problem>}
        </div>
      )}
      {FIELDS.map(({ field, label, hint, example, input }) => {
        const about = [hint && `call-${field}-hint`, problems[field] && `call-${field}-problem`].filter(Boolean).join(" ");
        return (
          <div key={field} className="flex flex-col gap-1">
            <label htmlFor={`call-${field}`} className="font-medium">{t(label)}</label>
            {hint && <p id={`call-${field}-hint`} className="text-soft">{t(hint)}</p>}
            <input
              autoComplete="off"
              placeholder={example && t(example)}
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
            {problems[field] && <Problem id={`call-${field}-problem`}>{fieldProblem(text, problems[field])}</Problem>}
          </div>
        );
      })}
      {needsCode && (
        <div className="flex flex-col gap-1">
          <label className="flex min-h-13 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              name="agreed"
              className="size-6 shrink-0 accent-accent"
              checked={judge.agreed}
              aria-required
              aria-describedby={tried && !judge.agreed ? "call-agreed-problem" : undefined}
              onChange={(event) => setJudge({ ...judge, agreed: event.target.checked })}
            />
            <span>{t("callPersonAgreed")}</span>
          </label>
          {tried && !judge.agreed && <Problem id="call-agreed-problem">{t("tickAgreed")}</Problem>}
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <Button className="grow" onClick={onCancel}>{t("cancel")}</Button>
        <Button type="submit" look="main" className="w-auto! grow">{t("goOn")}</Button>
      </div>
    </form>
  );
}

function Preview({ request, judge, pretend, onStarted, onChange }: {
  request: CallRequest;
  judge: Judge;
  pretend: boolean;
  onStarted: (id: string) => void;
  onChange: () => void;
}) {
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState("");
  const { t, known } = useText();
  const pressed = useRef(false); // two quick taps come before the button is drawn as off
  const { contactName, task, area, preferredTime, maxPrice } = request;

  async function callNow() {
    if (pressed.current) return;
    pressed.current = true;
    setStarting(true);
    setProblem("");
    try {
      onStarted((await post<{ id: string }>("/api/calls", { ...request, ...judge })).id);
    } catch (error) {
      // Only an answer from our server means that nobody was called.
      setProblem(error instanceof ApiError && error.message
        ? known(error.message)
        : t("callUnsure"));
      pressed.current = false;
      setStarting(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <StepTitle>{t("callCheck")}</StepTitle>
      <div className="flex flex-col gap-3 wrap-anywhere">
        <Bold line="callWill" values={{ name: contactName }} />
        <Bold line="callAbout" values={{ task, area }} />
        <Bold line="callAsksTime" values={{ time: preferredTime }} />
      </div>
      <SafeNote>{t("callLimit", { price: rupees(maxPrice) })}</SafeNote>
      <p className="text-soft">{t("callPrivacy")}</p>
      {pretend && <p className="font-medium">{t("callPretend")}</p>}
      {problem && <Problem>{problem}</Problem>}
      <Button look="main" disabled={starting} onClick={callNow}>
        {starting ? <><Spinner />{t("callStarting")}</> : <><PhoneIcon />{t("callNow")}</>}
      </Button>
      <Button disabled={starting} onClick={onChange}><ArrowLeftIcon />{t("change")}</Button>
    </div>
  );
}

type Ended = Pick<TaskCall, "status" | "result" | "contactName" | "maxPrice">;

/** What the call came to, in a sentence. A yes means they agreed. Nothing here says that the work is done. */
function endingOf({ status, result, contactName, maxPrice }: Ended, { t }: AppText): { kind: "yes" | "no" | "decide" | "again"; title: string; more: string } {
  if (status === "no_answer" || status === "busy") return { kind: "again", title: t("callNotPicked"), more: "" };
  if (status !== "finished" || !result) return { kind: "again", title: t("callNotThrough"), more: "" };
  const { outcome, agreedTime, price, note } = result;
  if (isAgreed(result, maxPrice)) return { kind: "yes", title: t("callSaidYes", { name: contactName, time: agreedTime, price }), more: note };
  if (outcome === "no") return { kind: "no", title: t("cannotDoIt", { name: contactName }), more: note };
  const time = agreedTime && t("callTheirTime", { time: agreedTime });
  return { kind: "decide", title: price ? t("callTheirPrice", { price }) : t("callNothing"), more: [time, note].filter(Boolean).join(" ") };
}

function DialLink({ phone }: { phone: string }) {
  const { t } = useText();
  return <a className={buttonStyles.main} href={`tel:${indianPhone(phone) ?? ""}`}><PhoneIcon />{t("callYourself")}</a>;
}

/** How a call ended, and what to do next. onAgain is missing when the task no longer needs a call. */
function Ending({ call, onAgain, onClose }: { call: TaskCall; onAgain?: (someoneElse: boolean) => void; onClose: () => void }) {
  const text = useText();
  const { t } = text;
  const { kind, title, more } = endingOf(call, text);
  const other = (look: "main" | "second") => onAgain && <Button look={look} onClick={() => onAgain(true)}>{t("askSomeoneElse")}</Button>;
  return (
    <div className="flex flex-col gap-4">
      <StepTitle>{title}</StepTitle>
      {more && <p className="wrap-anywhere">{more}</p>}
      {kind === "yes" && <p className="text-soft">{t("callNotDone")}</p>}
      {(kind === "decide" || (kind === "yes" && call.result?.needsUser)) && <DialLink phone={call.phone} />}
      {kind === "decide" && other("second")}
      {kind === "no" && other("main")}
      {kind === "again" && onAgain && <Button look="main" onClick={() => onAgain(false)}><PhoneIcon />{t("callAgain")}</Button>}
      {kind === "again" && other("second")}
      {kind !== "yes" && <Button look="quiet" onClick={onClose}>{t("close")}</Button>}
    </div>
  );
}

const EXAMPLE: Ended = {
  status: "finished", contactName: "Ramesh", maxPrice: 500,
  result: { outcome: "yes", agreedTime: "Tuesday 11 AM", price: "₹300", note: "", needsUser: false },
};

/** A finished call that never happened. It asks our server nothing and changes no task. */
function Example({ onClose }: { onClose: () => void }) {
  const text = useText();
  const { t } = text;
  const ended = { ...EXAMPLE, result: { ...EXAMPLE.result!, agreedTime: t("callTimeExample") } };
  return (
    <div className="flex flex-col gap-4">
      <p className="rounded-box bg-warn-soft px-4 py-3 font-medium text-warn">{t("callExample")}</p>
      <StepTitle>{endingOf(ended, text).title}</StepTitle>
      <p>{t("callExampleAsked")}</p>
      <p>{t("callExampleYes")}</p>
      <p className="text-soft">{t("callNotDone")}</p>
      <Button onClick={onClose}><ArrowLeftIcon />{t("back")}</Button>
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
  const { t } = useText();
  const allowed = canCall(task);
  const [server, setServer] = useState<{ ready: boolean; pretend: boolean; code: boolean } | null>(null);
  const [step, setStep] = useState<"closed" | "example" | "form" | "preview">("closed");
  const [form, setForm] = useState<Form | null>(null);
  const [judge, setJudge] = useState(NO_JUDGE);
  const lost = useAnswer(task.id, call);

  useEffect(() => {
    if (!allowed) return;
    let left = false;
    // Without an answer the button stays away.
    get<{ ready: boolean; pretend: boolean; code: boolean }>("/api/calls").then((answer) => { if (!left) setServer(answer); }, () => {});
    return () => { left = true; };
  }, [allowed]);

  const forget = () => changeTask(task.id, (current) => (current.call?.id === call?.id ? { ...current, call: undefined } : current));

  async function open(next: "form" | "preview", someoneElse = false) {
    const start = startForm(task, await findMyName());
    setForm(someoneElse ? { ...start, contactName: "", phone: "" } : start);
    // Someone else has to be asked first. And after a reload the passcode is gone.
    if (someoneElse) setJudge({ ...judge, agreed: false });
    setStep(server?.code && !(judge.code && judge.agreed) ? "form" : next);
    if (call) forget();
  }

  if (call?.status === "calling") {
    return (
      <Card>
        {lost ? (
          <div className="flex flex-col gap-4">
            <StepTitle>{t("callNoNews")}</StepTitle>
            <p>{t("callMaybe", { name: call.contactName })}</p>
            <DialLink phone={call.phone} />
            <Button onClick={() => { setStep("closed"); forget(); }}>{t("close")}</Button>
          </div>
        ) : (
          <div className="flex flex-col gap-4 text-center">
            <RoundIcon look="strong"><PhoneIcon /></RoundIcon>
            <StepTitle>{t("calling", { name: call.contactName })}</StepTitle>
            <p className="flex items-center justify-center gap-2"><Spinner />{t("callWaiting")}</p>
            <p>{t("callMinutes")}</p>
            <p className="text-soft">{t("callLeave")}</p>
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
        <Button onClick={() => open("form")}><PhoneIcon />{t("callForMe")}</Button>
        <p className="text-soft">{t("callHint")}</p>
        <Button look="quiet" onClick={() => setStep("example")}>{t("callSeeExample")}</Button>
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
          judge={judge}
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
          startJudge={judge}
          needsCode={server.code}
          onCancel={() => setStep("closed")}
          onReady={(ready, withJudge) => {
            setForm(ready);
            setJudge(withJudge);
            setStep("preview");
          }}
        />
      )}
    </Card>
  );
}
