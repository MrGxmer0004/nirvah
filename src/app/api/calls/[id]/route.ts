import { readCall } from "@/lib/callStore";
import { fromStore } from "@/lib/http";

/** How the call is going. Only the phone that started it knows the id. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return fromStore(() => readCall(id));
}
