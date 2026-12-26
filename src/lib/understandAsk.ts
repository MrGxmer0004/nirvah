import type { Asker, Understood } from "./types";
import { understandRecap } from "./understand";

/** Works out an ask whose sender is already known. A stand-in until the understanding builder's version arrives. */
export async function understandAsk(text: string, from: Asker): Promise<Understood> {
  return { ...(await understandRecap(`${from.name} asked me: ${text}`)), askedBy: from };
}
