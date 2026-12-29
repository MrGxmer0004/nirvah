import type { ComponentProps } from "react";
import { ShieldIcon } from "./icons";

// On a PC a button is as wide as its words, and it answers to the mouse.
const BASE =
  "inline-flex cursor-pointer lg:w-auto lg:self-start lg:px-6 min-h-13 items-center justify-center gap-2 rounded-box px-5 py-3 text-center font-medium text-balance select-none transition duration-100 not-disabled:active:scale-[0.98] motion-reduce:active:scale-100! disabled:cursor-not-allowed";
// A button that can't be pressed yet still has words that are easy to read.
const OFF = "disabled:border-transparent disabled:bg-accent-soft disabled:text-soft";

export const buttonStyles = {
  main: `${BASE} ${OFF} min-h-14 w-full bg-accent text-white not-disabled:hover:bg-ink not-disabled:active:bg-ink`,
  second: `${BASE} ${OFF} border border-line bg-card text-ink not-disabled:hover:border-accent not-disabled:hover:bg-good-soft not-disabled:active:bg-accent-soft`,
  quiet: `${BASE} text-soft underline underline-offset-4 not-disabled:hover:text-ink not-disabled:active:text-ink disabled:no-underline`,
};

// Other languages have longer words and taller letters than English, and a word must not be cut in half.
export const titleStyle =
  "font-serif text-[2.5rem] leading-[1.12] tracking-tight text-balance wrap-anywhere [&:not(:lang(en))]:text-[1.75rem] [&:not(:lang(en))]:leading-snug [&:not(:lang(en))]:tracking-normal";
/** Someone's own words, or the one fact a card is about. */
export const quoteStyle = "font-serif text-[1.625rem] leading-snug break-words";

/** A heading whose last part, or a name in it, is in green italics. */
export function Accented({ text, accent }: { text: string; accent: string }) {
  const at = accent ? text.lastIndexOf(accent) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      {/* Hindi, Tamil and the rest have no italics, and a slanted copy is hard to read. */}
      <em className={`text-accent ${/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(accent) ? "not-italic" : ""}`}>{accent}</em>
      {text.slice(at + accent.length)}
    </>
  );
}

/** The small green line above a list. */
export function Label({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 font-medium tracking-wider text-accent uppercase [&:not(:lang(en))]:tracking-normal">
      <span aria-hidden="true" className="size-2 rounded-full bg-accent" />
      {children}
    </h2>
  );
}

export function Button({
  look = "second",
  className = "",
  ...props
}: ComponentProps<"button"> & { look?: keyof typeof buttonStyles }) {
  return <button type="button" className={`${buttonStyles[look]} ${className}`} {...props} />;
}

export function Card({ className = "", ...props }: ComponentProps<"section">) {
  return <section className={`fade-in rounded-box border border-line bg-card p-5 ${className}`} {...props} />;
}

/** A soft green square with an icon in it. */
export function Tile({ children }: { children: React.ReactNode }) {
  return <span className="flex size-11 shrink-0 items-center justify-center rounded-box bg-accent-soft text-accent">{children}</span>;
}

/** A promise about safety, with a shield. */
export function SafeNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex gap-3 rounded-box border border-line bg-good-soft px-4 py-3">
      <span className="pt-0.5 text-accent"><ShieldIcon /></span>
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </p>
  );
}

const ROUND = {
  strong: "bg-accent text-white ring-accent-soft",
  soft: "bg-accent-soft text-accent ring-good-soft",
  calm: "bg-page text-soft ring-page",
};

/** The round sign at the top of a card that says how things stand. */
export function RoundIcon({ look, children }: { look: keyof typeof ROUND; children: React.ReactNode }) {
  return (
    <span className={`mx-auto my-2 flex size-24 shrink-0 items-center justify-center rounded-full ring-8 [&>svg]:size-10 ${ROUND[look]}`}>
      {children}
    </span>
  );
}

/** The big tick. It draws itself once. */
export function BigTick() {
  return (
    <svg viewBox="0 0 128 128" className="mx-auto size-32 shrink-0" fill="none" aria-hidden="true">
      <circle cx="64" cy="64" r="64" className="fill-accent-soft" />
      <circle cx="64" cy="64" r="56" className="fill-accent" />
      <circle cx="64" cy="64" r="20" className="fill-white" />
      <path
        d="m55 64.5 6.5 6.5L73.5 58"
        pathLength={1}
        className="draw stroke-accent"
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Fills the screen: what it says sits in the middle, and the buttons stay near the thumb. */
export function Screen({ lang, children, buttons }: { lang?: string; children: React.ReactNode; buttons?: React.ReactNode }) {
  return (
    <div lang={lang} className="fade-in flex flex-1 flex-col gap-6 lg:mx-auto lg:mt-10 lg:mb-auto lg:w-full lg:max-w-160 lg:flex-none">
      <div className="my-auto flex flex-col gap-4">{children}</div>
      {buttons && <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:justify-center">{buttons}</div>}
    </div>
  );
}

/** A grey shape where something is still loading. */
export function Grey({ className }: { className: string }) {
  return <span className={`block animate-pulse rounded-box bg-line ${className}`} />;
}

export function Problem({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className="fade-in rounded-box bg-warn-soft px-4 py-3 wrap-anywhere text-warn">
      {children}
    </p>
  );
}

export const fieldStyle =
  "w-full rounded-box border border-field bg-card px-4 py-3 text-ink placeholder:text-soft aria-invalid:border-warn aria-invalid:ring-1 aria-invalid:ring-warn";

/** A set of choices where one can be picked. */
export function Choices<T extends string>({
  legend,
  name,
  options,
  value,
  problem,
  onChoose,
}: {
  legend: string;
  name: string;
  options: [T, string][];
  value: T | null;
  problem?: string;
  onChoose: (value: T) => void;
}) {
  return (
    <fieldset id={name} tabIndex={-1} className="min-w-0 outline-none!" aria-describedby={problem ? `${name}-problem` : undefined}>
      <legend className="mb-3 font-serif text-[1.75rem] leading-tight wrap-anywhere">{legend}</legend>
      {/* Two in a row, or one when a word is too long for half the width. */}
      <div className="flex flex-wrap gap-3">
        {options.map(([option, label]) => (
          <label
            key={option}
            className={`relative flex min-h-14 grow basis-[calc(50%-0.375rem)] cursor-pointer items-center rounded-box border bg-card px-4 py-2 font-medium transition duration-100 hover:border-accent active:scale-[0.98] motion-reduce:active:scale-100 ${problem ? "border-warn" : "border-line"} has-checked:border-accent has-checked:bg-accent-soft has-checked:text-accent has-checked:ring-1 has-checked:ring-accent has-focus-visible:outline-3 has-focus-visible:outline-accent`}
          >
            <input type="radio" className="sr-only" name={name} checked={value === option} onChange={() => onChoose(option)} />
            {label}
          </label>
        ))}
      </div>
      {problem && <div className="mt-3"><Problem id={`${name}-problem`}>{problem}</Problem></div>}
    </fieldset>
  );
}
