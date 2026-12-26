import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { StoreError } from "@/lib/store";
import { Problem } from "./ui";

/** The frame around the two pages that people without the app see. */
export function AskerPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-6 py-6">
      <header className="flex min-h-12 items-center">
        <p className="font-serif text-3xl tracking-tight">{APP_NAME}</p>
      </header>
      <main>
        <Suspense fallback={<p role="status">Opening…</p>}>{children}</Suspense>
      </main>
    </div>
  );
}

/** Reads from the store, or gives the sentence to show instead. */
export async function orProblem<T>(work: Promise<T>): Promise<{ value: T } | { problem: React.ReactNode }> {
  try {
    return { value: await work };
  } catch (error) {
    if (!(error instanceof StoreError)) console.error("Page failed.", error instanceof Error ? error.name : "unknown");
    const message = error instanceof StoreError ? error.message : "Something went wrong on our side. Try again.";
    return { problem: <Problem>{message}</Problem> };
  }
}
