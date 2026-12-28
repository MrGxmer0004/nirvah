// "Call for me": what the screen and the server both know (section 23.16).

export interface CallRequest {
  ownerName: string;
  contactName: string;
  phone: string;          // +91 and 10 digits
  task: string;
  area: string;           // never a full address
  preferredTime: string;
  maxPrice: number;       // rupees
}

export type CallStatus = "calling" | "finished" | "no_answer" | "busy" | "failed";

export interface CallResult {
  outcome: "yes" | "no" | "unclear";  // "yes" means they agreed, not that the work is done
  agreedTime: string;
  price: string;
  note: string;
  needsUser: boolean;
}

export interface CallView { id: string; status: CallStatus; result: CallResult | null }

export type CallField = keyof CallRequest;

const MAX_PRICE = 100_000;

const MISSING: Record<CallField, string> = {
  ownerName: "Write your first name.",
  contactName: "Write who to call.",
  phone: "Write a phone number with 10 digits.",
  task: "Write what you need.",
  area: "Write your area.",
  preferredTime: "Write a time that suits you.",
  maxPrice: "Write the highest price in rupees, as a whole number.",
};

const MAX_LENGTH: Partial<Record<CallField, number>> = { ownerName: 60, contactName: 60, task: 200, area: 80, preferredTime: 60 };

/** "098765 43210" as "+919876543210", or null when it is not an Indian number with 10 digits. */
export function indianPhone(value: string): string | null {
  const digits = value.replace(/[\s().-]/g, "").match(/^(?:\+?91|0)?([1-9]\d{9})$/);
  return digits && `+91${digits[1]}`;
}

export const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

/** Every amount in "₹300 to visit, 1,200 for parts". */
export const amountsIn = (price: string) => (price.replace(/(\d),(?=\d)/g, "$1").match(/\d+(\.\d+)?/g) ?? []).map(Number);

/** A clear yes: a time, a price, and nothing above the user's limit. Anything less is for the user to decide. */
export function isAgreed(result: CallResult | null, maxPrice: number): boolean {
  const amounts = amountsIn(result?.price ?? "");
  return result?.outcome === "yes" && result.agreedTime !== "" && amounts.length > 0 && amounts.every((amount) => amount <= maxPrice);
}

const PRIVATE =
  /\b(otp|password|passcode|cvv|upi|aadhaar|aadhar|bank (account|details)|card (number|details)|account number|pay|paying|payment|transfer|lend|money|cash)\b|\bpin\b(?! ?code)|\b(paise|paisa|rupaye|rupay)\b.{0,30}\b(bhej|de|do|transfer)|ओटीपी|पासवर्ड|(पैसे|रुपये|रुपए).{0,30}(भेज|दे)/i;

/** About a secret or a payment. Nirvah never phones anyone about those. */
export const isPrivate = (words: string) => PRIVATE.test(words);

/** The checked request, or a sentence for each field that is missing or wrong. */
export function readCallRequest(value: unknown): { request: CallRequest } | { problems: Partial<Record<CallField, string>> } {
  const given = (value ?? {}) as Record<string, unknown>;
  const text = (field: CallField) => String(typeof given[field] === "string" ? given[field] : "").replace(/\s+/g, " ").trim();
  const price = typeof given.maxPrice === "number" ? given.maxPrice : Number(text("maxPrice").replace(/[₹,\s]/g, "") || NaN);
  const request: CallRequest = {
    ownerName: text("ownerName"),
    contactName: text("contactName"),
    phone: indianPhone(text("phone")) ?? "",
    task: text("task"),
    area: text("area"),
    preferredTime: text("preferredTime"),
    maxPrice: Number.isInteger(price) && price > 0 && price <= MAX_PRICE ? price : 0,
  };
  const problems: Partial<Record<CallField, string>> = {};
  for (const field of Object.keys(MISSING) as CallField[]) {
    const max = MAX_LENGTH[field];
    if (!request[field]) problems[field] = MISSING[field];
    else if (max && String(request[field]).length > max) problems[field] = `Keep this under ${max} letters.`;
  }
  return Object.keys(problems).length > 0 ? { problems } : { request };
}
