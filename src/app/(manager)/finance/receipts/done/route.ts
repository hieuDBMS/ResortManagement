import { finishReceipt } from "@/lib/receipts/store";

/** Seconds; it is a few small requests to the database and to Google. */
export const maxDuration = 30;

/** Writes down a picture that the browser has put on Google Drive (FR-F26, ADR 0026). */
export async function POST(request: Request) {
  const said = await request.json().catch(() => ({}));
  return Response.json(await finishReceipt(said ?? {}));
}
