import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { StoreError } from "@/lib/store";
import { KnownProblem } from "./KnownProblem";
import { Card, Grey } from "./ui";

/** The frame around the pages that people without the app see. */
export function AskerPage({ loading, children }: { loading: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-6 py-6 lg:max-w-172 lg:py-8">
      <header className="flex min-h-12 items-center">
        <p className="font-serif text-3xl tracking-tight">{APP_NAME}</p>
      </header>
      <main className="flex flex-1 flex-col">
        <Suspense fallback={<div role="status" aria-label="Opening…" className="flex flex-1 flex-col gap-6">{loading}</div>}>{children}</Suspense>
      </main>
    </div>
  );
}

/** Grey shapes in the size of the ask form. */
export function AskLoading() {
  return (
    <>
      <Grey className="h-13 w-full" />
      <Grey className="h-22 w-4/5" />
      <Grey className="h-64 w-full" />
      <Grey className="h-72 w-full" />
    </>
  );
}

/** The same for the card on the status page. */
export function StatusLoading() {
  return (
    <Card className="my-auto flex flex-col items-center gap-4">
      <span className="my-2 size-28 animate-pulse rounded-full bg-line" />
      <Grey className="h-11 w-4/5" />
      <Grey className="h-11 w-3/5" />
    </Card>
  );
}

/** And for the helper's page. */
export function HelperLoading() {
  return (
    <>
      <Grey className="h-13 w-40" />
      <Grey className="h-22 w-4/5" />
      <Grey className="h-40 w-full" />
      <Grey className="h-14 w-full" />
      <Grey className="h-14 w-full" />
    </>
  );
}

/** Reads from the store, or gives the sentence to show instead. */
export async function orProblem<T>(work: Promise<T>): Promise<{ value: T } | { problem: React.ReactNode }> {
  try {
    return { value: await work };
  } catch (error) {
    if (!(error instanceof StoreError)) console.error("Page failed.", error instanceof Error ? error.name : "unknown");
    const message = error instanceof StoreError ? error.message : "Something went wrong on our side. Try again.";
    return { problem: <KnownProblem sentence={message} /> };
  }
}
