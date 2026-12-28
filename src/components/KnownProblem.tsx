"use client";

import { useText } from "@/lib/language";
import { Problem } from "./ui";

/** What the server could not do, in the language of whoever opened the page. */
export function KnownProblem({ sentence }: { sentence: string }) {
  const { known, lang } = useText();
  return <div lang={lang}><Problem>{known(sentence)}</Problem></div>;
}
