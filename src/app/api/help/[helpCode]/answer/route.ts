import { readHelpResult } from "@/lib/helpStore";
import { fromStore } from "@/lib/http";

/** What the helper answered, only for the browser that made the link. */
export async function GET(request: Request, { params }: { params: Promise<{ helpCode: string }> }) {
  const { helpCode } = await params;
  return fromStore(() => readHelpResult(helpCode, request.headers.get("x-help-key") ?? ""));
}
