import "server-only";

import {
  receiptsPrompt,
  receiptsSchema,
  scanPrompt,
  type ScanKind,
  type ScanMediaType,
} from "@/lib/finance/scan";
import type { FinanceCatalogs } from "@/lib/finance/types";

/**
 * Sends receipt photos or PDFs to Gemini and returns its structured answers
 * (FR-F08, FR-F13, ADR 0004). Server only: the API key never reaches the browser.
 */

const API_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";

/** Used unless GEMINI_MODEL names another model. */
export const DEFAULT_SCAN_MODEL = "gemini-3.5-flash-lite";

const TIMEOUT_MS = 45_000;

/** Waits before trying again when Gemini is overloaded for a moment. */
const RETRY_DELAYS_MS = [1_500, 4_000];

export type ReceiptFile = { mediaType: ScanMediaType; base64: string };

/**
 * `stop` means the next request would fail too (no quota, overloaded, wrong
 * key), so the caller should not send the rest.
 */
export type ReadResult =
  /** The receipts found in each file, in the order of the files (FR-F14). */
  | { data: unknown[][]; error?: undefined }
  | { data?: undefined; error: string; stop: boolean };

export const SCAN_NOT_CONFIGURED =
  "Chức năng đọc hóa đơn chưa được cấu hình (thiếu hoặc sai GEMINI_API_KEY trên máy chủ). Hãy nhập tay.";
const SCAN_BUSY =
  "Dịch vụ đọc hóa đơn đang quá tải. Thử lại sau ít phút hoặc nhập tay.";
const SCAN_MINUTE_LIMIT =
  "Đã chạm giới hạn lượt đọc của Gemini. Chờ khoảng một phút rồi thử lại, hoặc nhập tay.";
const SCAN_DAY_LIMIT =
  "Đã hết lượt đọc hóa đơn hôm nay của Gemini; lượt mới có vào khoảng 14–15 giờ. Hãy nhập tay.";
const SCAN_FAILED = "Không đọc được hóa đơn lúc này. Thử lại hoặc nhập tay.";

/** The parts of an Interactions API response used here. */
type Interaction = {
  status?: string;
  steps?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
};

/** The model's answer, without its thinking steps. */
function outputText(interaction: Interaction): string {
  return (interaction.steps ?? [])
    .filter((step) => step.type === "model_output")
    .flatMap((step) => step.content ?? [])
    .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
    .join("");
}

const failed = (error: string, stop = false): ReadResult => ({ error, stop });

/**
 * The receipts of each file, or null when the answer is not as asked: a
 * receipt that cannot be matched to a file, or a file without an answer.
 */
function parseAnswers(text: string, count: number): unknown[][] | null {
  let answer: unknown;
  try {
    answer = JSON.parse(text);
  } catch {
    return null;
  }
  const receipts = (answer as { receipts?: unknown } | null)?.receipts;
  if (!Array.isArray(receipts)) return null;
  if (count === 1) return [receipts];
  const byFile: unknown[][] = Array.from({ length: count }, () => []);
  for (const receipt of receipts) {
    const file = (receipt as { file?: unknown } | null)?.file;
    const found = typeof file === "number" ? byFile[file - 1] : undefined;
    if (!found) return null;
    found.push(receipt);
  }
  return byFile.every((found) => found.length > 0) ? byFile : null;
}

/** Reads the files in one request; each holds one or more receipts. */
export async function readReceipts({
  kind,
  files,
  catalogs,
  today,
}: {
  kind: ScanKind;
  files: ReceiptFile[];
  catalogs: FinanceCatalogs;
  today: string;
}): Promise<ReadResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return failed(SCAN_NOT_CONFIGURED, true);

  const group = files.length > 1;
  // Photos keep the default (full) resolution: at "medium" the model
  // misread handwritten amounts more often (ADR 0004). It already thinks as little as possible.
  const body = JSON.stringify({
    model: process.env.GEMINI_MODEL?.trim() || DEFAULT_SCAN_MODEL,
    store: false, // do not keep the receipt as a stored interaction
    system_instruction: `${scanPrompt(kind, today)}\n${receiptsPrompt(files.length)}`,
    input: [
      ...files.flatMap(({ mediaType, base64 }, index) => [
        ...(group ? [{ type: "text", text: `Tệp ${index + 1}:` }] : []),
        {
          type: mediaType === "application/pdf" ? "document" : "image",
          mime_type: mediaType,
          data: base64,
        },
      ]),
      {
        type: "text",
        text: "Đọc từng chứng từ và trả về JSON theo schema.",
      },
    ],
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: receiptsSchema(kind, catalogs),
    },
  });

  try {
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });

      if (response.ok) {
        const interaction = (await response.json()) as Interaction;
        // Anything else was cut off, blocked or failed.
        const data =
          interaction.status === "completed"
            ? parseAnswers(outputText(interaction), files.length)
            : null;
        return data ? { data } : failed(SCAN_FAILED);
      }

      const detail = await response.text();
      console.error("readReceipts:", response.status, detail.slice(0, 500));
      if (response.status >= 500) {
        if (attempt >= RETRY_DELAYS_MS.length) return failed(SCAN_BUSY, true);
        await new Promise((resolve) =>
          setTimeout(resolve, RETRY_DELAYS_MS[attempt]),
        );
        continue;
      }
      // Never repeated automatically: that would only use up more quota.
      if (response.status === 429) {
        return failed(
          /per.?day/i.test(detail) ? SCAN_DAY_LIMIT : SCAN_MINUTE_LIMIT,
          true,
        );
      }
      // Google answers 400 (not 401) to a key it does not know.
      const badKey =
        response.status === 401 ||
        response.status === 403 ||
        detail.includes("API_KEY_INVALID");
      return badKey ? failed(SCAN_NOT_CONFIGURED, true) : failed(SCAN_FAILED);
    }
  } catch (error) {
    // Timeout or network failure.
    const name = (error as Partial<Error> | null)?.name ?? "unknown";
    console.error("readReceipts:", name);
    return name === "TimeoutError"
      ? failed(SCAN_BUSY, true)
      : failed(SCAN_FAILED);
  }
}
