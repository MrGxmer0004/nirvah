import type { AskLanguage } from "./asks";
import type { DraftStep, LanguageCode, Understood } from "./types";

export type StepState = "draft" | "approved" | "sent" | "confirmed" | "declined";
export type TaskState = "needs_approval" | "waiting" | "stuck" | "ready_to_tell" | "closed";

export interface SavedStep extends DraftStep { id: string; phone: string; state: StepState }

export interface SavedTask {
  id: string;
  createdAt: string;
  transcript: string;
  understood: Understood;
  steps: SavedStep[];
  language: LanguageCode;     // reply language, "hi-IN" unless the user changes it
  replyText: string | null;   // audio stays in page memory, never in storage
  doneByUser?: boolean;       // set by "I've done it", for a task that needs no message
  closedAt: string | null;    // set when the person who asked has been told
  // Only on a task that came from an ask, so tasks saved before asks existed still open.
  askId?: string;
  promisedAt?: string | null;
  askLanguage?: AskLanguage;
}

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

/** The only place that decides where a task stands. */
export function taskState(task: Pick<SavedTask, "steps" | "doneByUser" | "closedAt">): TaskState {
  if (task.closedAt) return "closed";
  // Nobody was asked, so only the user can say it is done. Empty is never "confirmed".
  if (task.steps.length === 0) return task.doneByUser ? "ready_to_tell" : "needs_approval";
  const is = (...states: StepState[]) => (step: SavedStep) => states.includes(step.state);
  if (task.steps.some(is("declined"))) return "stuck";
  if (task.steps.every(is("confirmed"))) return "ready_to_tell";
  if (task.steps.some(is("sent", "confirmed"))) return "waiting";
  return "needs_approval";
}

export type StepAction =
  | { type: "approve" }
  | { type: "sent" }
  | { type: "said_yes" }
  | { type: "cannot" }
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
    case "edit": {
      if (step.state === "sent" || step.state === "confirmed") return step;
      const same = step.to === action.to && step.phone === action.phone && step.text === action.text;
      if (same && step.state !== "declined") return step;
      return { ...step, to: action.to, phone: action.phone, text: action.text, state: "draft" };
    }
  }
}

export function updateStep(task: SavedTask, stepId: string, action: StepAction): SavedTask {
  if (task.closedAt) return task;
  return { ...task, steps: task.steps.map((step) => (step.id === stepId ? applyToStep(step, action) : step)) };
}

/** "I've done it", for a task where nobody had to be asked. */
export function markDoneByUser(task: SavedTask): SavedTask {
  return task.steps.length === 0 && !task.closedAt ? { ...task, doneByUser: true } : task;
}

export function closeTask(task: SavedTask): SavedTask {
  return taskState(task) === "ready_to_tell" ? { ...task, closedAt: new Date().toISOString() } : task;
}

/** What the spoken reply may be built from. Only confirmed steps are told as fact. */
export function confirmedFacts(task: SavedTask): string[] {
  return [
    `Asked for: ${task.understood.summary}`,
    ...task.steps
      .filter((step) => step.state === "confirmed")
      .map((step) => `Confirmed: ${step.to} said yes to "${step.text}"`),
    ...(task.steps.length === 0 && task.doneByUser ? ["Confirmed: the user has done it themselves"] : []),
  ];
}
