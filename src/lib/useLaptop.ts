"use client";

import { useSyncExternalStore } from "react";

// A mouse or a trackpad. Phones and tablets have a messages app, and most laptops don't.
const LAPTOP = "(hover: hover) and (pointer: fine)";

function subscribe(changed: () => void) {
  const query = matchMedia(LAPTOP);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

export const useLaptop = () => useSyncExternalStore(subscribe, () => matchMedia(LAPTOP).matches, () => false);

export const useAndroid = () => useSyncExternalStore(() => () => {}, () => /Android/.test(navigator.userAgent), () => false);
