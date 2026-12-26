import "server-only";

import { after } from "next/server";

import { managerClient } from "@/lib/auth";
import {
  DRIVE_MESSAGES,
  DriveError,
  openOnDrive,
  removeFromDrive,
  saveToDrive,
} from "@/lib/drive/drive";
import { parseIds } from "@/lib/finance/forms";
import {
  pictureName,
  RECEIPT_MAX_BYTES,
  RECEIPT_TYPES,
  typeOfBytes,
} from "@/lib/receipts/picture";
import {
  findRecords,
  LINK_COLUMN,
  sameBill,
  type Client,
} from "@/lib/receipts/records";
import type { KeepAnswer, ReceiptOwner } from "@/lib/receipts/types";
import { createClient } from "@/lib/supabase/server";

/** Keeping, showing and removing pictures of bills (FR-F26, ADR 0026). */

const KIND_NAMES: Record<ReceiptOwner, string> = {
  income: "Thu",
  expense: "Chi",
  document: "Kho",
};
export const isOwner = (value: string): value is ReceiptOwner =>
  Object.hasOwn(KIND_NAMES, value);

const later = (message: string): KeepAnswer => ({ problem: "later", message });
const refused = (message: string): KeepAnswer => ({
  problem: "refused",
  message,
});

const DATABASE_SILENT =
  "Chưa ghi được ảnh vào sổ. Ảnh vẫn nằm trong máy và sẽ được gửi lại.";

/** What went wrong with Drive, for the hosting logs; for the person a short sentence. */
function driveMessage(error: unknown): string {
  console.error("receipts:", error instanceof Error ? error.message : error);
  return DRIVE_MESSAGES[
    error instanceof DriveError ? error.problem : "unavailable"
  ];
}

/**
 * Puts a picture on Drive and ties it to its records. The phone chose the picture's id and
 * sends it again until it hears an answer: a second time only the ties are written.
 */
export async function keepReceipt(formData: FormData): Promise<KeepAnswer> {
  const file = formData.get("file");
  const owner = String(formData.get("owner") ?? "");
  const [id] = parseIds([String(formData.get("id") ?? "")]) ?? [];
  const wanted = parseIds(String(formData.get("records") ?? "").split(","));
  if (!(file instanceof File) || !isOwner(owner) || !id || !wanted) {
    return refused("Không rõ ảnh này của chứng từ nào.");
  }
  if (file.size > RECEIPT_MAX_BYTES) {
    return refused("Tệp quá lớn (tối đa 4 MB). Chụp lại hoặc nén tệp.");
  }

  const supabase = await managerClient();
  // The manager may only have signed out: the picture waits for them.
  if (!supabase) return later("Đăng nhập bằng tài khoản quản lý để gửi ảnh.");

  const [records, bill, known] = await Promise.all([
    findRecords(supabase, owner, wanted),
    sameBill(supabase, owner, wanted),
    supabase.from("receipt_files").select("id").eq("id", id).maybeSingle(),
  ]);
  if (records.error || bill.error || known.error) return later(DATABASE_SILENT);
  // Deleted before its picture arrived: there is nothing left to keep it for.
  if (records.data.length === 0) return { ok: true };

  if (!known.data) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = typeOfBytes(bytes);
    if (!type || !(type in RECEIPT_TYPES)) {
      return refused("Chỉ lưu được ảnh JPG, PNG, WEBP hoặc tệp PDF.");
    }
    const [first] = records.data;
    const amounts = records.data.map(({ amount }) => amount ?? 0);
    const name = pictureName(
      {
        ...first,
        kind: KIND_NAMES[owner],
        // One bill can be several incomes (FR-F09): its name says the whole of it.
        amount: amounts.reduce((sum, amount) => sum + amount, 0) || null,
      },
      type,
    );
    let driveId: string;
    try {
      driveId = await saveToDrive({
        name,
        type,
        bytes,
        month: first.date.slice(0, 7),
      });
    } catch (error) {
      return later(driveMessage(error));
    }
    const { error } = await supabase.from("receipt_files").insert({
      id,
      drive_id: driveId,
      name,
      mime_type: type,
      size: bytes.length,
    });
    if (error) {
      // Not in the book, so nobody would ever find it: only one copy stays.
      after(() => toBin([driveId]));
      if (error.code !== "23505") return later(DATABASE_SILENT);
    }
  }

  const found = new Set(records.data.map((record) => record.id));
  const { error } = await supabase.from("receipt_links").upsert(
    bill.data
      .filter((record) => record.owner !== owner || found.has(record.id))
      .map((record) => ({
        file_id: id,
        income_id: record.owner === "income" ? record.id : null,
        expense_id: record.owner === "expense" ? record.id : null,
        document_id: record.owner === "document" ? record.id : null,
      })),
    {
      onConflict: "file_id,income_id,expense_id,document_id",
      ignoreDuplicates: true,
    },
  );
  return error ? later(DATABASE_SILENT) : { ok: true };
}

/** A picture for whoever may read the books; row level security decides who that is. */
export async function readReceipt(id: string): Promise<Response> {
  const [wanted] = parseIds([id]) ?? [];
  if (!wanted) return new Response(null, { status: 404 });
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("receipt_files")
    .select("drive_id, name, mime_type")
    .eq("id", wanted)
    .maybeSingle();
  if (error) return new Response(null, { status: 503 });
  if (!data) return new Response(null, { status: 404 });
  try {
    return new Response(await openOnDrive(data.drive_id), {
      headers: {
        "Content-Type": data.mime_type,
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(data.name)}`,
        "X-Content-Type-Options": "nosniff",
        // A picture never changes. Only this browser may keep it, for a day.
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (error) {
    const gone = error instanceof DriveError && error.problem === "gone";
    return new Response(driveMessage(error), {
      status: gone ? 404 : 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

/** Takes a picture away from a record; the last one that lets go of it bins it. */
export async function removeReceipt(
  supabase: Client,
  owner: ReceiptOwner,
  recordId: string,
  fileId: string,
): Promise<{ error: { message: string } | null }> {
  const bill = await sameBill(supabase, owner, [recordId]);
  if (bill.error) return bill;
  const { error } = await supabase
    .from("receipt_links")
    .delete()
    .eq("file_id", fileId)
    .or(bill.data.map((r) => `${LINK_COLUMN[r.owner]}.eq.${r.id}`).join(","));
  if (error) return { error };
  await dropUnused(supabase, [fileId]);
  return { error: null };
}

/** The pictures of records that are about to be deleted, for dropUnused() afterwards. */
export async function picturesOf(
  supabase: Client,
  owner: ReceiptOwner,
  ids: string[],
): Promise<string[]> {
  const { data } = await supabase
    .from("receipt_links")
    .select("file_id")
    .in(LINK_COLUMN[owner], ids);
  // Deleting a record never waits for its pictures: without an answer they stay on Drive.
  return [...new Set((data ?? []).map((link) => link.file_id))];
}

/** Bins those of the pictures that belong to no record any more. */
export async function dropUnused(supabase: Client, fileIds: string[]) {
  if (fileIds.length === 0) return;
  const { data: used, error } = await supabase
    .from("receipt_links")
    .select("file_id")
    .in("file_id", fileIds);
  if (error) return;
  const inUse = new Set(used.map((link) => link.file_id));
  const unused = fileIds.filter((id) => !inUse.has(id));
  if (unused.length === 0) return;
  const { data: dropped } = await supabase
    .from("receipt_files")
    .delete()
    .in("id", unused)
    .select("drive_id");
  const driveIds = (dropped ?? []).map((file) => file.drive_id);
  if (driveIds.length > 0) after(() => toBin(driveIds));
}

async function toBin(driveIds: string[]) {
  for (const id of driveIds) {
    // What cannot be binned only stays on Drive, where the owner sees it.
    await removeFromDrive(id).catch(driveMessage);
  }
}
