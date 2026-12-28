/** What a helper answered. A yes means they agreed. It never means the thing is done. */
export type HelpAnswer = "yes" | "no";
/** All a helper may see. */
export interface HelpPage { owner: string; text: string; answer: HelpAnswer | null }
/** What the user gets back. */
export interface HelpResult { answer: HelpAnswer | null; note: string }

export const MAX_HELP_OWNER = 40;
export const MAX_HELP_TEXT = 500;
export const MAX_HELP_NOTE = 200;
