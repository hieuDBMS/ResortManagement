import "server-only";

import { after } from "next/server";

import { managerClient } from "@/lib/auth";
import {
  DRIVE_MESSAGES,
  DriveError,
  findOnDrive,
  openOnDrive,
  openUpload,
  removeFromDrive,
  saveToDrive,
  warmDrive,
  type FileOnDrive,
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
  type BillRecord,
  type Client,
} from "@/lib/receipts/records";
import type {
  KeepAnswer,
  ReceiptOwner,
  StartAnswer,
} from "@/lib/receipts/types";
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

const UNKNOWN = "Không rõ ảnh này của chứng từ nào.";
const TOO_LARGE = "Tệp quá lớn (tối đa 4 MB). Chụp lại hoặc nén tệp.";
const WRONG_TYPE = "Chỉ lưu được ảnh JPG, PNG, WEBP hoặc tệp PDF.";

/** What a phone says about a picture; checked here, so it may hold anything. */
type Said = { [name: string]: unknown };

/** A picture with what the book knows about it. */
type Bill = {
  supabase: Client;
  id: string;
  owner: ReceiptOwner;
  /** Those that still exist: none once they were deleted. */
  records: BillRecord[];
  /** The records that show the picture, also the other half of the same bill. */
  ties: Array<{ owner: ReceiptOwner; id: string }>;
  /** Where the picture lies on Drive, once it is in the book. */
  kept?: string;
};

/** Looks up what a picture belongs to, or says why it cannot be kept (now). */
async function readBill(
  said: Said,
): Promise<{ bill: Bill; answer?: undefined } | { answer: KeepAnswer }> {
  const owner = String(said.owner ?? "");
  const [id] = parseIds([String(said.id ?? "")]) ?? [];
  const wanted = Array.isArray(said.records)
    ? parseIds(said.records.map(String))
    : null;
  if (!isOwner(owner) || !id || !wanted) return { answer: refused(UNKNOWN) };

  const supabase = await managerClient();
  if (!supabase) {
    // The manager may only have signed out: the picture waits for them.
    return { answer: later("Đăng nhập bằng tài khoản quản lý để gửi ảnh.") };
  }
  const [records, ties, known] = await Promise.all([
    findRecords(supabase, owner, wanted),
    sameBill(supabase, owner, wanted),
    supabase
      .from("receipt_files")
      .select("drive_id")
      .eq("id", id)
      .maybeSingle(),
  ]);
  if (records.error || ties.error || known.error) {
    return { answer: later(DATABASE_SILENT) };
  }
  const found = new Set(records.data.map((record) => record.id));
  return {
    bill: {
      supabase,
      id,
      owner,
      records: records.data,
      ties: ties.data.filter(
        (record) => record.owner !== owner || found.has(record.id),
      ),
      kept: known.data?.drive_id,
    },
  };
}

/** What the file is called on Drive, and in the folder of which month. */
function placeOf({ id, owner, records }: Bill, type: string) {
  const [first] = records;
  // One bill can be several incomes (FR-F09): its name says the whole of it.
  const amount = records.reduce((sum, record) => sum + (record.amount ?? 0), 0);
  return {
    picture: id,
    name: pictureName(
      { ...first, kind: KIND_NAMES[owner], amount: amount || null },
      type,
    ),
    type,
    month: first.date.slice(0, 7),
  };
}

/** Shows the picture with its records. */
async function tie({ supabase, id, ties }: Bill): Promise<KeepAnswer> {
  const { error } = await supabase.from("receipt_links").upsert(
    ties.map((record) => ({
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

/** Writes into the book that a picture lies on Drive, and ties it to its records. */
async function writeDown(
  bill: Bill,
  file: { id: string; name: string; size: number },
  type: string,
): Promise<KeepAnswer> {
  const { supabase, id } = bill;
  const { error } = await supabase.from("receipt_files").insert({
    id,
    drive_id: file.id,
    name: file.name,
    mime_type: type,
    size: file.size,
  });
  if (error?.code === "23505") {
    // Sent twice at the same moment: one copy stays, never bin the one in the book.
    const { data } = await supabase
      .from("receipt_files")
      .select("drive_id")
      .eq("id", id)
      .maybeSingle();
    if (data && data.drive_id !== file.id) after(() => toBin([file.id]));
  } else if (error) {
    // It may be in the book all the same. The file keeps its mark: it is found next time.
    return later(DATABASE_SILENT);
  }
  return tie(bill);
}

/** Bins a file on Drive that has the mark of this picture and is not in the book. */
function binStray({ id, kept }: Bill, claimed?: string) {
  after(async () => {
    const stray = await findOnDrive(id, claimed).catch(() => null);
    if (stray && stray.id !== kept) await toBin([stray.id]);
  });
}

/** Takes over a file that lies on Drive already. */
async function accept(bill: Bill, file: FileOnDrive): Promise<KeepAnswer> {
  const type = typeOfBytes(file.head);
  if (type && type in RECEIPT_TYPES) return writeDown(bill, file, type);
  after(() => toBin([file.id]));
  return refused(WRONG_TYPE);
}

/**
 * First step of a picture: an address on Drive where the browser puts it by itself, which is
 * many times faster than through our server (ADR 0026). `origin` is the page that asks.
 */
export async function startReceipt(
  said: Said,
  origin: string | null,
): Promise<StartAnswer> {
  warmDrive();
  const read = await readBill(said);
  if (read.answer) return read.answer;
  const { bill } = read;
  const again = said.again === true;
  if (bill.records.length === 0) {
    // Deleted before its picture arrived: there is nothing left to keep it for.
    if (again) binStray(bill);
    return { ok: true };
  }
  if (bill.kept) return tie(bill);

  const type = String(said.type ?? "");
  const size = Number(said.size);
  if (!Object.hasOwn(RECEIPT_TYPES, type)) return refused(WRONG_TYPE);
  if (!Number.isInteger(size) || size <= 0) return refused(UNKNOWN);
  if (size > RECEIPT_MAX_BYTES) return refused(TOO_LARGE);
  try {
    const there = again ? await findOnDrive(bill.id) : null;
    if (there) return await accept(bill, there);
    return {
      upload: await openUpload({ ...placeOf(bill, type), size }, origin),
    };
  } catch (error) {
    return later(driveMessage(error));
  }
}

/** Last step: the browser says that Google has the picture. Looks, then writes it down. */
export async function finishReceipt(said: Said): Promise<KeepAnswer> {
  const claimed =
    typeof said.file === "string" && /^[\w-]{10,200}$/.test(said.file)
      ? said.file
      : undefined;
  const [id] = parseIds([String(said.id ?? "")]) ?? [];
  // Asked while the database answers; nothing is done with it before `readBill` agrees.
  const looking = id ? findOnDrive(id, claimed) : Promise.resolve(null);
  looking.catch(() => {});
  const read = await readBill(said);
  if (read.answer) return read.answer;
  const { bill } = read;
  const deleted = bill.records.length === 0;
  if (deleted || bill.kept) {
    // Another page of the same phone may have sent it as well: only one copy stays.
    if (claimed !== bill.kept) binStray(bill, claimed);
    return deleted ? { ok: true } : tie(bill);
  }
  try {
    const there = await looking;
    if (there) {
      // The attempt before may have arrived just after it was looked for.
      if (said.again === true) binStray({ ...bill, kept: there.id });
      return await accept(bill, there);
    }
    return { problem: "missing", message: "Google Drive chưa nhận được ảnh." };
  } catch (error) {
    return later(driveMessage(error));
  }
}

/**
 * The longer way, for a browser that cannot reach Google: the picture comes to our server,
 * which puts it on Drive.
 */
export async function keepReceipt(formData: FormData): Promise<KeepAnswer> {
  const file = formData.get("file");
  if (!(file instanceof File)) return refused(UNKNOWN);
  if (file.size > RECEIPT_MAX_BYTES) return refused(TOO_LARGE);
  const read = await readBill({
    id: formData.get("id"),
    owner: formData.get("owner"),
    records: String(formData.get("records") ?? "").split(","),
  });
  if (read.answer) return read.answer;
  const { bill } = read;
  if (bill.records.length === 0) return { ok: true };
  if (bill.kept) return tie(bill);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = typeOfBytes(bytes);
  if (!type || !(type in RECEIPT_TYPES)) return refused(WRONG_TYPE);
  try {
    const there = await findOnDrive(bill.id);
    if (there) return await accept(bill, there);
    const place = placeOf(bill, type);
    const id = await saveToDrive({ ...place, bytes });
    return await writeDown(
      bill,
      { id, name: place.name, size: bytes.length },
      type,
    );
  } catch (error) {
    return later(driveMessage(error));
  }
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
