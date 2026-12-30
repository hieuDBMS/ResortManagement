import { SCAN_GROUP } from "@/lib/finance/scan";
import { NOT_ON_DRIVE, SCAN_NOT_SENT } from "@/lib/finance/scan-client";
import {
  scanFinanceDocuments,
  scanFromDrive,
} from "@/lib/finance/scan-documents";
import type { SentScan } from "@/lib/finance/scan-drive";

/** Seconds; a little more than the browser waits (SCAN_WAIT_MS). */
export const maxDuration = 60;

/**
 * Reads receipt photos (FR-F08). A route and not a Server Action: it saves
 * nothing, the browser can give up on it, and Next.js runs Server Actions one
 * after another, so a stuck one would hold up the next reading and even the
 * save (FR-F20). The functions below check that the caller is a manager.
 *
 * The photos lie on Drive already, { kind, book, files: [{ id, type }] }, or come with the request
 * as form data when that did not work (FR-F28).
 */
export async function POST(request: Request) {
  if (request.headers.get("content-type")?.startsWith("application/json")) {
    const said = (await request.json().catch(() => null)) as {
      kind?: unknown;
      book?: unknown;
      files?: unknown;
    } | null;
    const files = Array.isArray(said?.files) ? said.files : [];
    const known = files.every(
      (file): file is SentScan =>
        typeof file?.id === "string" && typeof file.type === "string",
    );
    const answer =
      known && files.length > 0 && files.length <= SCAN_GROUP
        ? await scanFromDrive(said?.kind, said?.book, files)
        : null;
    return answer
      ? Response.json(answer)
      : Response.json({}, { status: NOT_ON_DRIVE });
  }
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json({ message: SCAN_NOT_SENT, stop: true });
  }
  return Response.json(await scanFinanceDocuments(formData));
}
