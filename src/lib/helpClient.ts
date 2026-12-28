// The user's side of a helper link. It holds nothing and saves nothing.
import { ApiError, post } from "./api";
import { MAX_HELP_TEXT, type HelpResult } from "./help";

export interface HelpLink { url: string; helpCode: string; helpKey: string }

/** Makes a link for one approved message. The key must stay in this browser. */
export async function makeHelpLink(ownerName: string, text: string): Promise<HelpLink> {
  const { helpCode, helpKey } = await post<Omit<HelpLink, "url">>("/api/help", { owner: ownerName, text });
  return { url: `${location.origin}/h/${helpCode}`, helpCode, helpKey };
}

const WAIT_MS = 2500;

/** The same, or null when it can't be made in time. A message must always go out, with or without the link. */
export async function tryHelpLink(ownerName: string, text: string): Promise<HelpLink | null> {
  if (!ownerName || text.length > MAX_HELP_TEXT) return null;
  const tooLate = new Promise<null>((done) => setTimeout(() => done(null), WAIT_MS));
  return Promise.race([makeHelpLink(ownerName, text).catch(() => null), tooLate]);
}

/** The helper's answer so far, or null if the link has ended. */
export async function readHelp(helpCode: string, helpKey: string): Promise<HelpResult | null> {
  const response = await fetch(`/api/help/${helpCode}/answer`, { headers: { "x-help-key": helpKey }, cache: "no-store" });
  if (response.status === 404) return null;
  if (!response.ok) throw new ApiError("", response.status);
  return (await response.json()) as HelpResult;
}
