import { fromStore } from "@/lib/http";
import { ownerName } from "@/lib/store";

export async function GET(_request: Request, { params }: { params: Promise<{ askCode: string }> }) {
  const { askCode } = await params;
  return fromStore(async () => ({ name: await ownerName(askCode) }));
}
