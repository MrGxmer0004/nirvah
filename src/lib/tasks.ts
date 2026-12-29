import type { AskLanguage } from "./asks";
import type { GuideAnswer } from "./guide";
import type { HelpAnswer } from "./help";
import type { ReminderTask } from "./reminders";
import type { OwnerAsk } from "./store";
import type { DraftStep, Understood } from "./types";
import { isAgreed, isPrivate, type CallResult, type CallStatus } from "./calls";

export type StepState = "draft" | "approved" | "sent" | "confirmed" | "declined";
export type TaskState = "needs_approval" | "waiting" | "stuck" | "arranged" | "ready_to_tell" | "closed";

export interface SavedStep extends DraftStep {
  id: string;
  phone: string;
  state: StepState;
  help?: StepHelp;            // only when the message went out with a link to answer
}

/** The helper's link, and what they answered there. The key never leaves this browser, except to read the answer. */
export interface StepHelp { url: string; helpCode: string; helpKey: string; answer?: HelpAnswer; note?: string }

/** The last "Call for me" of a task. Like the numbers on message cards, it stays in this browser. */
export interface TaskCall {
  id: string;
  contactName: string;
  phone: string;
  maxPrice: number;
  startedAt: string;
  status: CallStatus;
  result: CallResult | null;
  // What the call was about, for the confirmed step and for "Call again".
  asked: { task: string; area: string; preferredTime: string };
}

export interface SavedTask {
  id: string;
  createdAt: string;
  transcript: string;
  understood: Understood;
  steps: SavedStep[];
  language: AskLanguage;      // reply language, "hi-IN" unless the user changes it
  replyText: string | null;   // audio stays in page memory, never in storage
  replySpoken?: string | null; // the same reply in its own script: Devanagari for Hindi
  doneByUser?: boolean;       // set by "I've done it", for a task that needs no message
  closedAt: string | null;    // set when the person who asked has been told
  promisedAt?: string | null; // when the user said it will be done
  /** Set while phone alerts are on. The version is the one the server knows. */
  remind?: { mood: ReminderTask["mood"]; since: string; version: string };
  // Only on a task that came from an ask. All optional, so tasks saved before asks existed still open.
  askId?: string;
  tellMe?: boolean;           // false when the asker did not tick "Tell me when it's done"
  askLanguage?: AskLanguage;
  checked?: boolean;          // the user called, and a sensitive ask really came from them
  call?: TaskCall;
  guide?: TaskGuide;
}

/** "Find out how": being looked up, or the answer once there is one. */
export interface TaskGuide { id: string; startedAt: number; answer?: GuideAnswer }

export const STORAGE_KEY = "nirvah.tasks.v1";

export function newTask(transcript: string, understood: Understood): SavedTask {
  return {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    transcript,
    understood,
    steps: understood.steps.map((step) => ({ ...step, id: crypto.randomUUID(), phone: "", state: "draft" })),
    language: "hi-IN",
    replyText: null,
    doneByUser: false,
    closedAt: null,
  };
}

/** The task for an ask the user said yes to. It starts with the asker's own words, before Sarvam has read them. */
export function taskFromAsk(ask: OwnerAsk): SavedTask {
  const understood: Understood = {
    hasRequest: true, askedBy: ask.from, summary: ask.text.trim(), dueSpoken: null, blocker: null, steps: [],
  };
  return {
    ...newTask(ask.text, understood),
    language: ask.language,
    askId: ask.id,
    tellMe: ask.tellMe,
    promisedAt: ask.promisedAt,
    askLanguage: ask.language,
  };
}

/** Adds what Sarvam worked out, unless the user has already started on the task. */
export function addUnderstanding(task: SavedTask, understood: Understood): SavedTask {
  if (task.steps.length > 0 || task.doneByUser || task.closedAt) return task;
  // Someone may be pretending to be the asker. Keep their exact words, and write nobody a message about it.
  if (understood.sensitive) return { ...task, understood: { ...task.understood, sensitive: true } };
  if (!understood.hasRequest) return task;
  const { steps } = newTask(task.transcript, understood);
  return { ...task, understood: { ...understood, askedBy: task.understood.askedBy }, steps };
}

/** A sensitive ask stays closed off until the user has checked who sent it. */
export function mustCheckFirst(task: SavedTask): boolean {
  return Boolean(task.askId && task.understood.sensitive && !task.checked && !task.closedAt);
}

/** The only place that decides where a task stands. */
export function taskState(task: Pick<SavedTask, "understood" | "steps" | "doneByUser" | "closedAt" | "askId">): TaskState {
  if (task.closedAt) return "closed";
  if (task.doneByUser) return "ready_to_tell";
  // Nobody was asked, so only the user can say it is done. Empty is never "confirmed".
  if (task.steps.length === 0) return "needs_approval";
  const is = (...states: StepState[]) => (step: SavedStep) => states.includes(step.state);
  if (task.steps.some(is("declined"))) return "stuck";
  // To tell or remind someone, the message is the whole job. Nobody has to say yes to it.
  if (task.understood.tell) {
    if (!task.steps.every(is("sent", "confirmed"))) return "needs_approval";
    return task.askId ? "arranged" : "ready_to_tell";
  }
  // The asker's page will say "Done", and helpers who agreed have not done it yet.
  if (task.steps.every(is("confirmed"))) return task.askId ? "arranged" : "ready_to_tell";
  if (task.steps.some(is("sent", "confirmed"))) return "waiting";
  return "needs_approval";
}

export type StepAction =
  | { type: "approve" }
  | { type: "sent" }
  | { type: "said_yes" }
  | { type: "cannot" }
  | { type: "linked"; help: StepHelp }
  | { type: "helper_answered"; answer: HelpAnswer; note: string }
  | { type: "edit"; to: string; phone: string; text: string };

/** Moves one step on. An action that is not allowed from here changes nothing. */
export function applyToStep(step: SavedStep, action: StepAction): SavedStep {
  switch (action.type) {
    case "approve":
      return step.state === "draft" && step.to.trim() && step.text.trim() ? { ...step, state: "approved" } : step;
    case "sent":
      return step.state === "approved" ? { ...step, state: "sent" } : step;
    case "said_yes":
      return step.state === "sent" ? { ...step, state: "confirmed" } : step;
    case "cannot":
      return step.state === "sent" ? { ...step, state: "declined" } : step;
    case "linked":
      return step.state === "approved" ? { ...step, help: action.help } : step;
    case "helper_answered": {
      // An answer through the link proves that the message went out. They may also change their mind for a day.
      if (!step.help || step.state === "draft") return step;
      if (step.help.answer === action.answer && step.help.note === action.note) return step;
      const waiting: SavedStep = { ...step, state: "sent", help: { ...step.help, answer: action.answer, note: action.note } };
      return applyToStep(waiting, { type: action.answer === "yes" ? "said_yes" : "cannot" });
    }
    case "edit": {
      if (step.state === "sent" || step.state === "confirmed") return step;
      const same = step.to === action.to && step.phone === action.phone && step.text === action.text;
      if (same && step.state !== "declined") return step;
      // The link shows the old words, so a changed message gets a new one.
      return { ...step, to: action.to, phone: action.phone, text: action.text, state: "draft", help: undefined };
    }
  }
}

export function updateStep(task: SavedTask, stepId: string, action: StepAction): SavedTask {
  if (task.closedAt) return task;
  const changed = { ...task, steps: task.steps.map((step) => (step.id === stepId ? applyToStep(step, action) : step)) };
  if (action.type === "helper_answered" && action.answer === "no") {
    // A reply that said they agreed is no longer true.
    return { ...changed, replyText: null, replySpoken: null };
  }
  // The one who asked has just read the message, so there is nobody left to tell.
  return onlyTellsAsker(changed) ? closeTask(changed) : changed;
}

const sameName = (one: string, other: string) => one.trim().toLowerCase() === other.trim().toLowerCase();

/** "Tanishq asked me to remind him": the message goes to the one who asked. */
export const onlyTellsAsker = ({ understood, steps }: Pick<SavedTask, "understood" | "steps">) =>
  Boolean(understood.tell && steps.length > 0 && steps.every(({ to }) => sameName(to, understood.askedBy?.name ?? "")));

/** Only a message that asks for help gets a link. The words of a sensitive ask never go to the server. */
export const canGetLink = ({ understood }: Pick<SavedTask, "understood">) => !understood.tell && !understood.sensitive;

/** The message as it is sent. */
export const textToSend = ({ text, help }: Pick<SavedStep, "text" | "help">) => (help ? `${text}\n\nReply here: ${help.url}` : text);

/** "I've done it", for a task where nobody had to be asked, or for one that came from an ask. */
export function markDoneByUser(task: SavedTask): SavedTask {
  return (task.steps.length === 0 || task.askId) && !task.closedAt ? { ...task, doneByUser: true } : task;
}

export function closeTask(task: SavedTask): SavedTask {
  return taskState(task) === "ready_to_tell" ? { ...task, closedAt: new Date().toISOString() } : task;
}

/** The task in one line. Empty for a sensitive ask, so its words are never repeated outside the task itself. */
export const topicOf = ({ understood }: Pick<SavedTask, "understood">) => (understood.sensitive ? "" : understood.summary);

/** The reply as the asker reads it on their page. Hindi is easier to read there in its own script. */
export const replyForPage = (task: SavedTask) => task.replySpoken ?? task.replyText;

/** What the spoken reply may be built from. Only confirmed steps are told as fact. */
export function confirmedFacts(task: SavedTask): string[] {
  const askedFor = `Asked for: ${topicOf(task) || "your request"}`;
  const { tell } = task.understood;
  if (tell && task.steps.length > 0) {
    const sent = task.steps.filter(({ state }) => state === "sent" || state === "confirmed");
    if (sent.length === 0 && !task.doneByUser) return [askedFor];
    // Only that they know. Whether they did their part is not ours to say.
    return [askedFor, `Confirmed: the user has ${tell} ${(sent.length ? sent : task.steps).map(({ to }) => to).join(", ")}`];
  }
  // Once it is finished, who had agreed to help would read as a promise again.
  if (task.doneByUser) return [askedFor, "Confirmed: the user has done it themselves"];
  return [
    askedFor,
    ...task.steps
      .filter((step) => step.state === "confirmed")
      .map((step) => `Confirmed: ${step.to} said yes to "${step.text}"`),
  ];
}

/** Only an open task that has to be done. The words of a sensitive ask never leave the phone. */
export const canFindOut = (task: SavedTask) =>
  !task.understood.sensitive && !task.understood.tell && topicOf(task) !== "" && !["ready_to_tell", "closed"].includes(taskState(task));

/** "Call for me" is only for work that is still open, and never for a secret, a payment or passing on a message. */
export function canCall(task: SavedTask): boolean {
  const { sensitive, tell, summary } = task.understood;
  if (sensitive || tell || isPrivate(`${summary} ${task.transcript}`)) return false;
  return !["ready_to_tell", "closed"].includes(taskState(task));
}

/**
 * Keeps how a call went. A clear yes becomes a confirmed step: they agreed to come, and nothing says that it is done.
 * Only the first result of the call the task is waiting for changes anything.
 */
export function addCallResult(task: SavedTask, call: TaskCall): SavedTask {
  if (task.call?.id !== call.id || task.call.status !== "calling" || call.status === "calling") return task;
  const changed = { ...task, call };
  if (task.closedAt || task.doneByUser || call.status !== "finished" || !call.result || !isAgreed(call.result, call.maxPrice)) return changed;
  const agreed = {
    to: call.contactName,
    phone: call.phone,
    text: `${call.asked.task}, ${call.result.agreedTime}, ${call.result.price}`,
    state: "confirmed" as const,
  };
  const waiting = task.steps.findIndex(({ to, state }) => (state === "draft" || state === "approved") && sameName(to, call.contactName));
  const steps = waiting < 0
    ? [...task.steps, { id: call.id, purpose: "main" as const, ...agreed }]
    : task.steps.map((step, i) => (i === waiting ? { ...step, ...agreed } : step));
  // A reply made before does not know about this yet.
  return { ...changed, steps, replyText: null, replySpoken: null };
}
