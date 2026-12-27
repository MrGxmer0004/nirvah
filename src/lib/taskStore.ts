"use client";

import { useSyncExternalStore } from "react";
import type { OwnerAsk } from "./store";
import { STORAGE_KEY, taskFromAsk, type SavedTask } from "./tasks";

// Tasks live in this browser only. Every tab reads the same list.
const NONE: SavedTask[] = [];
let cachedRaw: string | null = null;
let cached: SavedTask[] = NONE;
const listeners = new Set<() => void>();

function read(): SavedTask[] {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  try {
    const parsed: unknown = JSON.parse(raw ?? "[]");
    cached = Array.isArray(parsed) ? (parsed as SavedTask[]) : NONE;
  } catch {
    cached = NONE;
  }
  return cached;
}

function write(tasks: SavedTask[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export const readTasks = read;

export function useTasks(): SavedTask[] {
  return useSyncExternalStore(subscribe, read, () => NONE);
}

export function addTask(task: SavedTask) {
  write([task, ...read()]);
}

/** The task for an ask, made only once however often the ask is read. */
export function addAskTask(ask: OwnerAsk): SavedTask {
  const existing = read().find((task) => task.askId === ask.id);
  if (existing) return existing;
  const task = taskFromAsk(ask);
  addTask(task);
  return task;
}

export function changeTask(id: string, change: (task: SavedTask) => SavedTask) {
  write(read().map((task) => (task.id === id ? change(task) : task)));
}

export function removeTask(id: string) {
  write(read().filter((task) => task.id !== id));
}

// The open task is kept in the address, so a reload comes back to it.
function subscribeToHash(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

export function useOpenTaskId(): string {
  return useSyncExternalStore(subscribeToHash, () => location.hash.slice(1), () => "");
}

export function openTask(id: string) {
  location.hash = id;
}
