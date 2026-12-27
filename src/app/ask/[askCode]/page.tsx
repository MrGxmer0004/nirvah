import type { Metadata } from "next";
import { AskForm } from "@/components/AskForm";
import { AskLoading, AskerPage, orProblem } from "@/components/AskerPage";
import { ownerName } from "@/lib/store";

// The address is private to the people it was sent to.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function Page({ params }: PageProps<"/ask/[askCode]">) {
  return <AskerPage loading={<AskLoading />}>{params.then(({ askCode }) => <Ask askCode={askCode} />)}</AskerPage>;
}

async function Ask({ askCode }: { askCode: string }) {
  const result = await orProblem(ownerName(askCode));
  return "problem" in result ? result.problem : <AskForm askCode={askCode} owner={result.value} />;
}
