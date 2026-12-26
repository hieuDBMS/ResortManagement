import { startReceipt } from "@/lib/receipts/store";
import type { StartAnswer } from "@/lib/receipts/types";

/** Seconds; it is a few small requests to the database and to Google. */
export const maxDuration = 30;

/**
 * Gives the browser an address on Google Drive for one picture of a bill (FR-F26). The
 * picture itself does not come here (ADR 0026).
 */
export async function POST(request: Request) {
  const said = await request.json().catch(() => ({}));
  const answer: StartAnswer = await startReceipt(
    said ?? {},
    request.headers.get("origin"),
  );
  return Response.json(answer);
}
