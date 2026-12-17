"use server";

import { NO_PERMISSION } from "@/lib/finance/errors";
import { todayInResort } from "@/lib/finance/period";
import { loadCatalogs } from "@/lib/finance/queries";
import {
  normalizeScan,
  SCAN_KINDS,
  SCAN_MAX_BYTES,
  SCAN_MEDIA_TYPES,
  type ScanKind,
  type ScanMediaType,
  type ScanResult,
} from "@/lib/finance/scan";
import { readReceipt } from "@/lib/finance/scan-reader";
import { createClient } from "@/lib/supabase/server";

export type ScanState =
  | { ok: true; data: ScanResult; message?: undefined }
  | { ok?: false; data?: undefined; message: string };

/**
 * Reads a photo or PDF of a receipt / invoice and returns values to fill the
 * expense, income or invoice form (FR-F08). Nothing is saved here: the
 * manager checks the filled form and saves it the usual way.
 */
export async function scanFinanceDocument(
  formData: FormData,
): Promise<ScanState> {
  const supabase = await createClient();
  const { data: isManager } = await supabase.rpc("is_manager");
  if (isManager !== true) return { message: NO_PERMISSION };

  const kind = String(formData.get("kind") ?? "") as ScanKind;
  if (!SCAN_KINDS.includes(kind)) {
    return { message: "Không rõ loại chứng từ cần đọc." };
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { message: "Chọn hoặc chụp ảnh hóa đơn trước." };
  }
  if (!SCAN_MEDIA_TYPES.includes(file.type as ScanMediaType)) {
    return {
      message: "Chỉ nhận ảnh JPG, PNG, WEBP, GIF hoặc tệp PDF.",
    };
  }
  if (file.size > SCAN_MAX_BYTES) {
    return { message: "Tệp quá lớn (tối đa 4 MB). Chụp lại hoặc nén tệp." };
  }

  const catalogs = await loadCatalogs(supabase);
  if (catalogs.data === null) return { message: catalogs.error };

  const today = todayInResort();
  const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  const read = await readReceipt({
    kind,
    mediaType: file.type as ScanMediaType,
    base64,
    catalogs: catalogs.data,
    today,
  });
  if (read.error !== undefined) return { message: read.error };

  const scan = normalizeScan(read.data, kind, catalogs.data, today);
  if (scan.error !== undefined) return { message: scan.error };
  return { ok: true, data: scan.data };
}
