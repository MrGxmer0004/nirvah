import type { ComponentProps } from "react";

const BASE =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 py-3 text-center font-semibold select-none disabled:cursor-not-allowed disabled:opacity-50";

export const buttonStyles = {
  main: `${BASE} w-full bg-accent text-white`,
  second: `${BASE} border-2 border-line bg-card text-ink`,
  quiet: `${BASE} text-soft underline underline-offset-4`,
};

export function Button({
  look = "second",
  className = "",
  ...props
}: ComponentProps<"button"> & { look?: keyof typeof buttonStyles }) {
  return <button type="button" className={`${buttonStyles[look]} ${className}`} {...props} />;
}

export function Card({ className = "", ...props }: ComponentProps<"section">) {
  return <section className={`rounded-3xl border border-line bg-card p-5 ${className}`} {...props} />;
}

export function Problem({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-2xl bg-warn-soft px-4 py-3 text-warn">
      {children}
    </p>
  );
}

export const fieldStyle = "w-full rounded-2xl border-2 border-line bg-card px-4 py-3 text-ink placeholder:text-soft";
