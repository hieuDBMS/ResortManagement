"use server";

import { managerClient } from "@/lib/auth";
import { NO_PERMISSION } from "@/lib/finance/errors";
import { todayInResort } from "@/lib/finance/period";
import { loadCatalogs } from "@/lib/finance/queries";
import {
  NOT_READABLE,
  normalizeScan,
  SCAN_GROUP,
  SCAN_KINDS,
  SCAN_MAX_BYTES,
  SCAN_MEDIA_TYPES,
  type ScanKind,
  type ScanMediaType,
  type ScanResult,
} from "@/lib/finance/scan";
import { readReceipts, type ReceiptFile } from "@/lib/finance/scan-reader";
import { uprightFiles } from "@/lib/finance/scan-upright";

export type ScanState =
  | { ok: true; data: ScanResult; message?: undefined }
  | { ok?: false; data?: undefined; message: string };

/**
 * For each file sent, one state per receipt found in it (at least one), or a
 * message when nothing could be read.
 */
export type ScanBatchState =
  | { results: ScanState[][]; message?: undefined }
  | {
      results?: undefined;
      message: string;
      /** The next request would fail too: do not send more files. */
      stop: boolean;
    };

function checkFile(file: unknown): string | undefined {
  if (!(file instanceof File) || file.size === 0) {
    return "Chọn hoặc chụp ảnh hóa đơn trước.";
  }
  if (!SCAN_MEDIA_TYPES.includes(file.type as ScanMediaType)) {
    return "Chỉ nhận ảnh JPG, PNG, WEBP, GIF hoặc tệp PDF.";
  }
  if (file.size > SCAN_MAX_BYTES) {
    return "Tệp quá lớn (tối đa 4 MB). Chụp lại hoặc nén tệp.";
  }
}

/**
 * Reads up to SCAN_GROUP photos or PDFs, each with one or more receipts
 * (FR-F14), with a single Gemini request and returns values to fill the
 * expense or income form (FR-F08, FR-F13). Nothing is saved here: the manager checks the filled
 * form and saves it the usual way.
 */
export async function scanFinanceDocuments(
  formData: FormData,
): Promise<ScanBatchState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION, stop: true };

  const kind = String(formData.get("kind") ?? "") as ScanKind;
  if (!SCAN_KINDS.includes(kind)) {
    return { message: "Không rõ loại chứng từ cần đọc.", stop: true };
  }

  const sent = formData.getAll("file");
  if (sent.length === 0 || sent.length > SCAN_GROUP) {
    return { message: `Gửi từ 1 đến ${SCAN_GROUP} ảnh mỗi lần.`, stop: false };
  }
  // A file that cannot be read is answered here, without using a request.
  const problems = sent.map(checkFile);
  const good = sent.filter((_, i) => !problems[i]) as File[];
  const answers: ScanState[][] = [];

  if (good.length > 0) {
    const catalogs = await loadCatalogs(supabase);
    if (catalogs.data === null) return { message: catalogs.error, stop: true };
    const shared = { kind, catalogs: catalogs.data, today: todayInResort() };
    const photos = await Promise.all(
      good.map(async (file): Promise<ReceiptFile> => ({
        mediaType: file.type as ScanMediaType,
        base64: Buffer.from(await file.arrayBuffer()).toString("base64"),
      })),
    );
    // The purchase book is wide, so its pages are often photographed sideways.
    const files = kind === "expense" ? await uprightFiles(photos) : photos;
    const toStates = (receipts: unknown[]): ScanState[] => {
      const states = receipts.map((raw): ScanState => {
        const scan = normalizeScan(raw, kind, shared.catalogs, shared.today);
        return scan.error !== undefined
          ? { message: scan.error }
          : { ok: true, data: scan.data };
      });
      // An unreadable receipt next to readable ones is kept, so that the
      // manager knows it is missing; otherwise the whole file failed.
      return states.some((state) => state.ok)
        ? states
        : [{ message: NOT_READABLE }];
    };

    const read = await readReceipts({ ...shared, files });
    if (read.data) {
      answers.push(...read.data.map(toStates));
    } else if (read.stop) {
      return { message: read.error, stop: true };
    } else if (files.length === 1) {
      answers.push([{ message: read.error }]);
    } else {
      // One bad file can spoil the shared answer: read them one by one.
      let stopped: string | undefined;
      for (const file of files) {
        if (stopped) {
          answers.push([{ message: stopped }]);
          continue;
        }
        const one = await readReceipts({ ...shared, files: [file] });
        if (one.data) {
          answers.push(toStates(one.data[0]));
        } else {
          answers.push([{ message: one.error }]);
          if (one.stop) stopped = one.error;
        }
      }
    }
  }

  return {
    results: problems.map((message) =>
      message ? [{ message }] : answers.shift()!,
    ),
  };
}
