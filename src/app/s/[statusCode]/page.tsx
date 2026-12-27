import type { Metadata } from "next";
import { AskerPage, StatusLoading, orProblem } from "@/components/AskerPage";
import { StatusCard } from "@/components/StatusCard";
import { readStatus } from "@/lib/store";

// The address is private to the person who asked.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function Page({ params }: PageProps<"/s/[statusCode]">) {
  return <AskerPage loading={<StatusLoading />}>{params.then(({ statusCode }) => <Status statusCode={statusCode} />)}</AskerPage>;
}

async function Status({ statusCode }: { statusCode: string }) {
  const result = await orProblem(readStatus(statusCode));
  return "problem" in result ? result.problem : <StatusCard statusCode={statusCode} view={result.value} />;
}
