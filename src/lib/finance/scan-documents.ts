import "server-only";

import { managerClient } from "@/lib/auth";
import { warmDrive } from "@/lib/drive/drive";
import type { FinanceBook } from "@/lib/finance/books";
import { NO_PERMISSION } from "@/lib/finance/errors";
import { todayInResort } from "@/lib/finance/period";
import { loadCatalogs } from "@/lib/finance/queries";
import {
  isEmptyDay,
  NOT_READABLE,
  normalizeScan,
  SCAN_GROUP,
  SCAN_KINDS,
  SCAN_MAX_BYTES,
  SCAN_MEDIA_TYPES,
  type ScanBatchState,
  type ScanKind,
  type ScanMediaType,
  type ScanState,
} from "@/lib/finance/scan";
import { compareReadings, type Reading } from "@/lib/finance/scan-check";
import { takeScans, type SentScan } from "@/lib/finance/scan-drive";
import {
  readReceipts,
  type ReadResult,
  type ReceiptFile,
} from "@/lib/finance/scan-reader";
import { uprightFiles } from "@/lib/finance/scan-upright";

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

/** The form that asks is in one book, and only its sources and funds may fill it (FR-F29). */
const bookOf = (asked: unknown): FinanceBook =>
  asked === "fish" ? "fish" : "resort";

type Catalogs = ReturnType<typeof loadCatalogs>;
type Shared = Omit<Parameters<typeof readReceipts>[0], "files" | "signal">;

/**
 * The purchase book is wide and bills are laid side by side: both are often photographed
 * sideways, and names lose their accents when read that way (FR-F19). A single photo is read
 * at the same time as its direction is found: most are upright, and then nothing was waited for.
 */
async function readUpright(
  shared: Shared,
  photos: ReceiptFile[],
): Promise<{ files: ReceiptFile[]; read: ReadResult; early: boolean }> {
  const sideways = new AbortController();
  const asItIs =
    photos.length === 1
      ? readReceipts({ ...shared, files: photos, signal: sideways.signal })
      : undefined;
  const files = await uprightFiles(photos);
  if (asItIs && files[0] === photos[0]) {
    return { files, read: await asItIs, early: true };
  }
  sideways.abort();
  return {
    files,
    read: await readReceipts({ ...shared, files }),
    early: false,
  };
}

/** Receipt photos that came with the request (FR-F08). */
export async function scanFinanceDocuments(
  formData: FormData,
): Promise<ScanBatchState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION, stop: true };
  return scan(formData.get("kind"), formData.getAll("file"), () =>
    loadCatalogs(supabase, bookOf(formData.get("book"))),
  );
}

/**
 * Receipt photos that the browser has put on Drive (FR-F28); null when they cannot be had
 * from there, so that the browser sends them itself.
 */
export async function scanFromDrive(
  kind: unknown,
  book: unknown,
  sent: SentScan[],
): Promise<ScanBatchState | null> {
  warmDrive();
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION, stop: true };
  const catalogs = loadCatalogs(supabase, bookOf(book));
  // Handled below, unless the photos are missing.
  catalogs.catch(() => {});
  const files = await takeScans(sent);
  return files && scan(kind, files, () => catalogs);
}

/**
 * Reads up to SCAN_GROUP photos or PDFs, each with one or more receipts
 * (FR-F14), with one request to each of two models (FR-F28) and returns values to fill the
 * expense or income form (FR-F08, FR-F13). Nothing is saved here: the manager checks the filled
 * form and saves it the usual way.
 */
async function scan(
  asked: unknown,
  sent: unknown[],
  load: () => Catalogs,
): Promise<ScanBatchState> {
  const kind = String(asked ?? "") as ScanKind;
  if (!SCAN_KINDS.includes(kind)) {
    return { message: "Không rõ loại chứng từ cần đọc.", stop: true };
  }

  if (sent.length === 0 || sent.length > SCAN_GROUP) {
    return { message: `Gửi từ 1 đến ${SCAN_GROUP} ảnh mỗi lần.`, stop: false };
  }
  // A file that cannot be read is answered here, without using a request.
  const problems = sent.map(checkFile);
  const good = sent.filter((_, i) => !problems[i]) as File[];
  const answers: ScanState[][] = [];

  if (good.length > 0) {
    const catalogs = await load();
    if (catalogs.data === null) return { message: catalogs.error, stop: true };
    const shared = { kind, catalogs: catalogs.data, today: todayInResort() };
    const photos = await Promise.all(
      good.map(async (file): Promise<ReceiptFile> => ({
        mediaType: file.type as ScanMediaType,
        base64: Buffer.from(await file.arrayBuffer()).toString("base64"),
      })),
    );
    const toReading = (raw: unknown): Reading => {
      const scan = normalizeScan(raw, kind, shared.catalogs, shared.today);
      return {
        raw,
        state:
          scan.error !== undefined
            ? { message: scan.error }
            : { ok: true, data: scan.data },
      };
    };
    const toReadings = (receipts: unknown[]) =>
      receipts.filter((raw) => !isEmptyDay(raw)).map(toReading);
    const toStates = (receipts: unknown[], second?: unknown[]): ScanState[] => {
      const states = compareReadings(
        toReadings(receipts),
        second && toReadings(second),
        shared.catalogs,
      );
      // An unreadable receipt next to readable ones is kept, so that the
      // manager knows it is missing; otherwise the whole file failed.
      return states.some((state) => state.ok)
        ? states
        : [{ message: NOT_READABLE }];
    };

    const started = Date.now();
    const { files, read, early } = await readUpright(shared, photos);
    // Shows in the hosting logs where the time goes; nothing of the receipt.
    console.info(
      `scan: ${kind}, ${files.length} file(s), ${Date.now() - started} ms, ${early ? "read as it was" : "turned first"}, ${read.data && read.second ? "read twice" : "read once"}`,
    );
    if (read.data) {
      answers.push(
        ...read.data.map((found, i) => toStates(found, read.second?.[i])),
      );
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
          answers.push(toStates(one.data[0], one.second?.[0]));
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
