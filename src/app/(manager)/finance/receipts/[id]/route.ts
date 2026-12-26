import { readReceipt } from "@/lib/receipts/store";

/** One picture of a bill, straight from the owner's Drive (FR-F26). */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return readReceipt((await params).id);
}
