import { keepReceipt } from "@/lib/receipts/store";
import type { KeepAnswer } from "@/lib/receipts/types";

/** Seconds; Drive takes a few, a slow phone some more. */
export const maxDuration = 60;

const BROKEN: KeepAnswer = {
  problem: "later",
  message: "Ảnh chưa tới nơi. Sẽ tự gửi lại.",
};

/**
 * Takes the picture of a bill (FR-F26) from a browser that could not put it on Google Drive
 * by itself (./start, ADR 0026). A route and not a Server Action: pictures are sent in the
 * background, and a slow one must not hold up the next save.
 */
export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json(BROKEN);
  }
  return Response.json(await keepReceipt(formData));
}
