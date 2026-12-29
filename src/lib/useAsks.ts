"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, get, post } from "./api";
import { endOwner, readOwner } from "./ownerStore";
import type { OwnerAsk } from "./store";
import { addAskTask } from "./taskStore";

/** The user's asks, read when the home screen opens and when the tab comes back into view. */
export function useAsks(ownerKey: string | null, onHome: boolean) {
  const [state, setState] = useState<{ asks: OwnerAsk[]; now: number; failed: boolean }>({ asks: [], now: 0, failed: false });

  const check = useCallback(async () => {
    if (!ownerKey) return;
    try {
      const { asks } = await get<{ asks: OwnerAsk[] }>("/api/asks", ownerKey);
      // A yes given just before the page closed must not be lost: the asker has already seen it.
      asks.filter((ask) => ask.status === "promised").forEach(addAskTask);
      setState({ asks, now: Date.now(), failed: false });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) endOwner();
      else setState((current) => ({ ...current, failed: true }));
    }
  }, [ownerKey]);

  useEffect(() => {
    if (!onHome) return;
    const onShow = () => {
      if (document.visibilityState === "visible") void check();
    };
    onShow();
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [check, onHome]);

  const replace = (changed: OwnerAsk) =>
    setState((current) => ({ ...current, asks: current.asks.map((ask) => (ask.id === changed.id ? changed : ask)) }));

  // True until the first answer, so the home screen does not jump when the asks arrive.
  const checking = ownerKey !== null && state.now === 0 && !state.failed;
  return { ...state, asks: ownerKey ? state.asks : [], checking, check, replace };
}

type Answer =
  | { action: "accept" }
  | { action: "change_time"; promisedAt: string }
  | { action: "decline"; replyText: string | null }
  | { action: "done"; replyText: string | null };

export async function answerAsk(id: string, answer: Answer): Promise<OwnerAsk> {
  return (await post<{ ask: OwnerAsk }>(`/api/asks/${id}`, answer, readOwner()?.ownerKey)).ask;
}

/** The same for a task that is already open. An ask or link that has ended by now must not keep the task from closing. */
export async function updateAskOf(id: string, answer: Answer): Promise<void> {
  try {
    await answerAsk(id, answer);
  } catch (error) {
    if (!(error instanceof ApiError && (error.status === 401 || error.status === 404))) throw error;
  }
}
