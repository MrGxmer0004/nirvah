import { fromIndia, inDays } from "./indiaTime";

/** A stand-in until the understanding builder's version arrives: always tomorrow at 6 PM. */
export async function suggestTime(summary: string, dueSpoken: string | null, now: number): Promise<{ at: string; reason: string }> {
  void summary;
  void dueSpoken;
  return { at: fromIndia(`${inDays(1, now)}T18:00`)!, reason: "Tomorrow evening is a simple start. Change it if it doesn't suit you." };
}
