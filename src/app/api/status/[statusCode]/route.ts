import { fromStore } from "@/lib/http";
import { readStatus } from "@/lib/store";

export async function GET(_request: Request, { params }: { params: Promise<{ statusCode: string }> }) {
  const { statusCode } = await params;
  return fromStore(() => readStatus(statusCode));
}
