import "server-only";

import { failed, readAll, type Loaded } from "@/lib/finance/queries";
import {
  findRecords,
  type BillRecord,
  type Client,
} from "@/lib/receipts/records";
import type { Photos, Receipt, ReceiptOwner } from "@/lib/receipts/types";

/** Which pictures of bills belong to which records (FR-F26). The pictures are on Drive. */

const fail = (error: Parameters<typeof failed>[0]) =>
  failed(
    error,
    "Database chưa có bảng ảnh hóa đơn: hãy chạy migration (npm run db:push). Xem docs/deployment.md.",
  );

const OWNERS: Record<ReceiptOwner, { select: string; date: string }> = {
  income: {
    select:
      "id, owner:income_id, receipt_files (id, name, mime_type, created_at), incomes!inner (income_date)",
    date: "incomes.income_date",
  },
  expense: {
    select:
      "id, owner:expense_id, receipt_files (id, name, mime_type, created_at), expenses!inner (expense_date)",
    date: "expenses.expense_date",
  },
  document: {
    select:
      "id, owner:document_id, receipt_files (id, name, mime_type, created_at), stock_documents!inner (doc_date)",
    date: "stock_documents.doc_date",
  },
};

type Row = { owner: string; receipt_files: Receipt & { created_at: string } };

/** The pictures of every record of one kind dated in the period, the first taken first. */
export async function listPhotos(
  supabase: Client,
  owner: ReceiptOwner,
  period: { from: string; to: string },
): Promise<Loaded<Photos>> {
  const { select, date } = OWNERS[owner];
  const { data, error } = await readAll((from, to) =>
    supabase
      .from("receipt_links")
      // Written out above for each owner; the client cannot read a type from it.
      .select(select as "id", { count: "exact" })
      .gte(date, period.from)
      .lte(date, period.to)
      .order("id")
      .range(from, to),
  );
  if (error) return fail(error);
  return { data: photosOf(data as Row[]), error: null };
}

export type Bill = { record: BillRecord; pictures: Receipt[] };

/** A record of any kind with its pictures, for a link that only knows its id. */
export async function loadBill(
  supabase: Client,
  id: string,
): Promise<Loaded<Bill | null>> {
  const [links, ...found] = await Promise.all([
    supabase
      .from("receipt_links")
      .select("id, receipt_files (id, name, mime_type, created_at)")
      .or(`income_id.eq.${id},expense_id.eq.${id},document_id.eq.${id}`),
    findRecords(supabase, "income", [id]),
    findRecords(supabase, "expense", [id]),
    findRecords(supabase, "document", [id]),
  ]);
  if (links.error) return fail(links.error);
  const broken = found.find((result) => result.error);
  if (broken?.error) return fail(broken.error);
  const [record] = found.flatMap((result) => result.data ?? []);
  if (!record) return { data: null, error: null };
  const rows = links.data as unknown as Array<Omit<Row, "owner">>;
  return {
    data: {
      record,
      pictures: photosOf(rows.map((row) => ({ ...row, owner: id })))[id] ?? [],
    },
    error: null,
  };
}

function photosOf(rows: Row[]): Photos {
  const photos: Photos = {};
  const sorted = [...rows].sort((a, b) =>
    a.receipt_files.created_at.localeCompare(b.receipt_files.created_at),
  );
  for (const { owner, receipt_files: file } of sorted) {
    (photos[owner] ??= []).push({
      id: file.id,
      name: file.name,
      mime_type: file.mime_type,
    });
  }
  return photos;
}
