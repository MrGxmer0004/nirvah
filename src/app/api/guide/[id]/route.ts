import { readGuideView } from "@/lib/guideAgent";
import { fromStore } from "@/lib/http";

export const maxDuration = 30;

/** Working, ready or failed. Only the browser that asked knows the id. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fromStore(() => readGuideView(id));
}
