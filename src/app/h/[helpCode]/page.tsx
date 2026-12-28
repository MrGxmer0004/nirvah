import type { Metadata } from "next";
import { AskerPage, HelperLoading } from "@/components/AskerPage";
import { HelperPage } from "@/components/HelperPage";
import type { HelpPage } from "@/lib/help";
import { readHelpPage } from "@/lib/helpStore";
import { StoreError } from "@/lib/store";

// The address is private to the helper.
export const metadata: Metadata = {
  title: "Can you help?",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function Page({ params }: PageProps<"/h/[helpCode]">) {
  return <AskerPage loading={<HelperLoading />}>{params.then(({ helpCode }) => <Help helpCode={helpCode} />)}</AskerPage>;
}

async function Help({ helpCode }: { helpCode: string }) {
  let page: HelpPage | "gone" | "failed";
  try {
    page = await readHelpPage(helpCode);
  } catch (error) {
    if (!(error instanceof StoreError)) console.error("Page failed.", error instanceof Error ? error.name : "unknown");
    page = error instanceof StoreError ? "gone" : "failed";
  }
  return <HelperPage helpCode={helpCode} page={page} />;
}
