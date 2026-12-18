import { SCAN_NOT_SENT } from "@/lib/finance/scan-client";
import { scanFinanceDocuments } from "@/lib/finance/scan-documents";

/** Seconds; a little more than the browser waits (SCAN_WAIT_MS). */
export const maxDuration = 60;

/**
 * Reads receipt photos (FR-F08). A route and not a Server Action: it saves
 * nothing, the browser can give up on it, and Next.js runs Server Actions one
 * after another, so a stuck one would hold up the next reading and even the
 * save (FR-F20). scanFinanceDocuments checks that the caller is a manager.
 */
export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json({ message: SCAN_NOT_SENT, stop: true });
  }
  return Response.json(await scanFinanceDocuments(formData));
}
