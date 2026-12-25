import { SarvamError, chatJson, withOneRetry } from "./sarvam";
import type { DraftStep, Relation, Understood } from "./types";
import { UNDERSTAND_SYSTEM_PROMPT, UNDERSTOOD_SCHEMA } from "./understandPrompt";

const RELATIONS: Relation[] = ["parent", "family", "friend", "other"];
const MAX_STEPS = 3;
const SHOP_WORDS = /shop|store|medical|chemist|pharmacy|clinic|hospital|office|bank|tailor|bakery|laundry|service|centre|center|mechanic/i;

// Section 22.7 fixes these, so code decides them and not the model.
const PARENT_WORDS = /^(mummy|mumma|mum|mom|mama|maa|ma|amma|mother|papa|dad|daddy|baba|appa|father|मम्मी|माँ|मां|पापा)$/i;
const FAMILY_WORDS = /\b(didi|di|bhaiya|bhai|behen|sister|brother|dada|dadi|nana|nani|grandma|grandpa|cousin|chacha|chachi|mausi|mausa|bua|fufa|mama ji|mami|tau|tai|uncle|aunty|aunt)$|(दीदी|भैया|भाई|दादी|दादा|नानी|नाना|चाचा|चाची|मौसी|बुआ)$/i;

const NO_REQUEST: Understood = {
  hasRequest: false,
  askedBy: null,
  summary: "",
  dueSpoken: null,
  blocker: null,
  steps: [],
};

function unreadable(): SarvamError {
  return new SarvamError("Nirvah could not work that out.", true);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Was this name said? Can only be judged when the recap is in Roman letters. */
function wasSpoken(name: string, transcript: string): boolean {
  if (/[^\u0000-\u024f\u2000-\u206f]/.test(transcript + name)) return true;
  const spoken = transcript.toLowerCase();
  return name.toLowerCase().split(/\s+/).some((word) => word.length > 1 && spoken.includes(word));
}

function checkRelation(name: string, fromModel: unknown): Relation {
  if (PARENT_WORDS.test(name)) return "parent";
  if (FAMILY_WORDS.test(name)) return "family";
  return RELATIONS.find((known) => known === fromModel) ?? "other";
}

function checkSteps(value: unknown, transcript: string, asker: string, hasBlocker: boolean): DraftStep[] {
  if (!Array.isArray(value)) throw unreadable();
  const byRecipient = new Map<string, DraftStep>();

  for (const raw of value as Record<string, unknown>[]) {
    const to = text(raw?.to);
    const message = text(raw?.text);
    if (!to || !message) continue;
    // The person who asked hears back at the end, not as a request.
    if (to.toLowerCase() === asker.toLowerCase()) continue;
    // A person nobody mentioned was made up by the model.
    if (!SHOP_WORDS.test(to) && !wasSpoken(to, transcript)) continue;

    const purpose = raw.purpose === "clear_blocker" && hasBlocker ? "clear_blocker" : "main";
    const key = to.toLowerCase();
    const earlier = byRecipient.get(key);
    // One message per person. The one that clears the blocker is the useful one.
    if (!earlier || (earlier.purpose === "main" && purpose === "clear_blocker")) {
      byRecipient.set(key, { purpose, to, text: message });
    }
  }

  const steps = [...byRecipient.values()];
  // When one person is all it takes to get past the blocker, that is the purpose.
  if (hasBlocker && steps.length === 1 && !SHOP_WORDS.test(steps[0].to)) steps[0].purpose = "clear_blocker";

  return steps
    .sort((a, b) => Number(a.purpose === "clear_blocker") - Number(b.purpose === "clear_blocker"))
    .slice(0, MAX_STEPS);
}

function checkUnderstood(value: unknown, transcript: string): Understood {
  if (typeof value !== "object" || value === null) throw unreadable();
  const raw = value as Record<string, unknown>;
  if (typeof raw.hasRequest !== "boolean") throw unreadable();
  if (!raw.hasRequest) return NO_REQUEST;

  const asker = raw.askedBy as Record<string, unknown> | null;
  const name = text(asker?.name);
  const summary = text(raw.summary);
  // No asker, no task. The model said there is a request, so let it try again.
  if (!name || !summary) throw unreadable();

  const blocker = text(raw.blocker) || null;
  const due = text(raw.dueSpoken);
  const dueWasSpoken = transcript.toLowerCase().includes(due.toLowerCase());

  return {
    hasRequest: true,
    askedBy: { name, relation: checkRelation(name, asker?.relation) },
    summary,
    dueSpoken: due && dueWasSpoken ? due : null,
    blocker,
    steps: checkSteps(raw.steps, transcript, name, blocker !== null),
  };
}

export async function understandRecap(transcript: string): Promise<Understood> {
  return withOneRetry(async () => {
    const answer = await chatJson(UNDERSTAND_SYSTEM_PROMPT, transcript, "understood", UNDERSTOOD_SCHEMA);
    return checkUnderstood(answer, transcript);
  });
}
