import type { ComponentProps } from "react";

const BASE =
  "inline-flex min-h-13 items-center justify-center gap-2 rounded-box px-5 py-3 text-center font-medium text-balance select-none disabled:cursor-not-allowed disabled:opacity-50";

export const buttonStyles = {
  main: `${BASE} min-h-14 w-full bg-accent text-white`,
  second: `${BASE} border border-line bg-card text-ink`,
  quiet: `${BASE} text-soft underline underline-offset-4`,
};

// Other languages have longer words and taller letters than English, and a word must not be cut in half.
export const titleStyle =
  "font-serif text-[2.5rem] leading-[1.12] tracking-tight text-balance break-words [&:not(:lang(en))]:text-[1.75rem] [&:not(:lang(en))]:leading-snug [&:not(:lang(en))]:tracking-normal";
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
    <h2 className="flex items-center gap-2 font-medium tracking-wider text-accent uppercase">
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
  return <section className={`rounded-box border border-line bg-card p-5 ${className}`} {...props} />;
}

export function Problem({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-box bg-warn-soft px-4 py-3 text-warn">
      {children}
    </p>
  );
}

export const fieldStyle = "w-full rounded-box border border-field bg-card px-4 py-3 text-ink placeholder:text-soft";

/** A set of choices where one can be picked. */
export function Choices<T extends string>({
  legend,
  name,
  options,
  value,
  onChoose,
}: {
  legend: string;
  name: string;
  options: [T, string][];
  value: T | null;
  onChoose: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-3 font-serif text-[1.75rem] leading-tight break-words">{legend}</legend>
      <div className="grid grid-cols-2 gap-3">
        {options.map(([option, label]) => (
          <label
            key={option}
            className="relative flex min-h-14 cursor-pointer items-center rounded-box border border-line bg-card px-4 py-2 font-medium last:odd:col-span-2 has-checked:border-accent has-checked:bg-accent-soft has-checked:text-accent has-checked:ring-1 has-checked:ring-accent has-focus-visible:outline-3 has-focus-visible:outline-accent"
          >
            <input type="radio" className="sr-only" name={name} checked={value === option} onChange={() => onChoose(option)} />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
