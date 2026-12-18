import "server-only";

import {
  askGemini,
  DEFAULT_SCAN_MODEL,
  FAST_MODEL,
  geminiKey,
  type GeminiInput,
} from "@/lib/finance/gemini";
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

/** For one request to one model. */
const TIMEOUT_MS = 35_000;

/** For all tries together; the browser gives up a little later (FR-F20). */
const DEADLINE_MS = 42_000;

/** With no answer after this long, the other model is asked as well. */
const STALL_MS = 3_500;
/** More time for each further photo in the request. */
const STALL_PER_FILE_MS = 2_500;

/** Wait before the last try, when both models are overloaded. */
const RETRY_DELAY_MS = 2_000;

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
  const apiKey = geminiKey();
  if (!apiKey) return failed(SCAN_NOT_CONFIGURED, true);

  const group = files.length > 1;
  // Photos keep the default (full) resolution: at "medium" the model
  // misread handwritten amounts more often (ADR 0004). It already thinks as little as possible.
  const request = {
    apiKey,
    instruction: `${scanPrompt(kind, today)}\n${receiptsPrompt(files.length)}`,
    input: [
      ...files.flatMap(({ mediaType, base64 }, index): GeminiInput[] => [
        ...(group
          ? [{ type: "text" as const, text: `Tệp ${index + 1}:` }]
          : []),
        {
          type: mediaType === "application/pdf" ? "document" : "image",
          mime_type: mediaType,
          data: base64,
        },
      ]),
      {
        type: "text" as const,
        text: "Đọc từng chứng từ và trả về JSON theo schema.",
      },
    ],
    schema: receiptsSchema(kind, catalogs),
  };

  const main =
    process.env.GEMINI_MODEL?.trim() ||
    (kind === "expense" ? FAST_MODEL : DEFAULT_SCAN_MODEL);
  const other = main === FAST_MODEL ? DEFAULT_SCAN_MODEL : FAST_MODEL;
  return firstAnswer(
    (model, signal) => readOnce({ ...request, model, signal }, files.length),
    [main, other, main],
    STALL_MS + STALL_PER_FILE_MS * (files.length - 1),
  );
}

type Attempt = {
  result: ReadResult;
  /** Why the other model may still read it: each has its own limits. */
  refused?: "overloaded" | "quota";
};

/** One request to one model. */
async function readOnce(
  request: Parameters<typeof askGemini>[0],
  count: number,
): Promise<Attempt> {
  try {
    const answer = await askGemini({
      ...request,
      signal: AbortSignal.any([
        request.signal,
        AbortSignal.timeout(TIMEOUT_MS),
      ]),
    });
    if (answer.text !== undefined) {
      const data = parseAnswers(answer.text, count);
      return { result: data ? { data } : failed(SCAN_FAILED) };
    }

    const { status, detail } = answer;
    console.error("readReceipts:", request.model, status, detail.slice(0, 500));
    if (status >= 500) {
      return { result: failed(SCAN_BUSY, true), refused: "overloaded" };
    }
    // Never sent to the same model again: that would only use up more quota.
    if (status === 429) {
      return {
        result: failed(
          /per.?day/i.test(detail) ? SCAN_DAY_LIMIT : SCAN_MINUTE_LIMIT,
          true,
        ),
        refused: "quota",
      };
    }
    // Google answers 400 (not 401) to a key it does not know.
    const badKey =
      status === 401 || status === 403 || detail.includes("API_KEY_INVALID");
    return {
      result: badKey ? failed(SCAN_NOT_CONFIGURED, true) : failed(SCAN_FAILED),
    };
  } catch (error) {
    if (request.signal.aborted) return { result: failed(SCAN_FAILED) };
    // Timeout or network failure.
    const name = (error as Partial<Error> | null)?.name ?? "unknown";
    console.error("readReceipts:", request.model, name);
    return {
      result:
        name === "TimeoutError" ? failed(SCAN_BUSY, true) : failed(SCAN_FAILED),
    };
  }
}

/**
 * Asks the main model; when it refuses, or is silent for `stallMs`, asks the
 * other one too and takes whichever reads the receipts first. When both fail
 * and the main one was overloaded, it gets one last try. Reading saves
 * nothing, so asking twice is safe.
 */
function firstAnswer(
  ask: (model: string, signal: AbortSignal) => Promise<Attempt>,
  models: [main: string, other: string, main: string],
  stallMs: number,
): Promise<ReadResult> {
  return new Promise((resolve) => {
    const others = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let next = 0;
    let pending = 0;
    let done = false;
    let main: Attempt | undefined;

    const finish = (result: ReadResult) => {
      done = true;
      clearTimeout(timer);
      clearTimeout(deadline);
      others.abort();
      resolve(result);
    };
    const start = async () => {
      clearTimeout(timer);
      const turn = next++;
      pending += 1;
      if (turn === 0) timer = setTimeout(start, stallMs);
      const attempt = await ask(models[turn], others.signal);
      pending -= 1;
      if (done) return;
      if (attempt.result.data) return finish(attempt.result);
      // Only the main model's word counts when the receipt was not read.
      if (turn !== 1) {
        main = attempt;
        if (!attempt.refused) return finish(attempt.result);
      }
      if (pending > 0 || !main) return;
      clearTimeout(timer);
      if (next === 1) void start();
      else if (next === 2 && main.refused === "overloaded") {
        timer = setTimeout(start, RETRY_DELAY_MS);
      } else finish(main.result);
    };
    const deadline = setTimeout(
      () => finish(failed(SCAN_BUSY, true)),
      DEADLINE_MS,
    );
    void start();
  });
}
