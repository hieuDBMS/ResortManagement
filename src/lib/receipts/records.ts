import "server-only";

import type { FinanceBook } from "@/lib/finance/books";
import type { ReceiptOwner } from "@/lib/receipts/types";
import type { createClient } from "@/lib/supabase/server";

/** The records that a picture of a bill belongs to (FR-F26). */

export type Client = Awaited<ReturnType<typeof createClient>>;

export type BillRecord = {
  id: string;
  owner: ReceiptOwner;
  /** Whose money it is (FR-F29); the stock is the resort's. */
  book: FinanceBook;
  /** ISO date. */
  date: string;
  number: string;
  /** What it was: "Tiền phòng VIP 2", "Nhập kho PN-2612-0004". */
  text: string;
  amount: number | null;
};

export const LINK_COLUMN = {
  income: "income_id",
  expense: "expense_id",
  document: "document_id",
} as const satisfies Record<ReceiptOwner, string>;

type Found = { data: BillRecord[]; error: null } | { data: null; error: Error };

const failure = (error: { message: string }) => ({
  data: null,
  error: new Error(error.message),
});

/** Those of the wanted records that still exist. */
export async function findRecords(
  supabase: Client,
  owner: ReceiptOwner,
  ids: string[],
): Promise<Found> {
  if (owner === "document") {
    const { data, error } = await supabase
      .from("stock_documents")
      .select("id, number, doc_date, note, total_value")
      .in("id", ids);
    if (error) return failure(error);
    return {
      data: data.map((doc) => ({
        id: doc.id,
        owner,
        book: "resort",
        date: doc.doc_date,
        number: doc.number,
        text: doc.note ? `${doc.number} ${doc.note}` : doc.number,
        amount: doc.total_value,
      })),
      error: null,
    };
  }
  const { data, error } =
    owner === "income"
      ? await supabase
          .from("incomes")
          .select(
            "id, number, date:income_date, description, amount, category:income_categories!inner(book)",
          )
          .in("id", ids)
      : await supabase
          .from("expenses")
          .select(
            "id, number, date:expense_date, description, amount, category:expense_categories!inner(book)",
          )
          .in("id", ids);
  if (error) return failure(error);
  return {
    data: data.map(({ description, category, ...row }) => ({
      ...row,
      owner,
      book: category.book,
      text: description,
    })),
    error: null,
  };
}

/** A goods receipt and the expense that it wrote are one bill: both show its pictures. */
export async function sameBill(
  supabase: Client,
  owner: ReceiptOwner,
  ids: string[],
): Promise<
  | { data: Array<{ owner: ReceiptOwner; id: string }>; error: null }
  | { data: null; error: Error }
> {
  const own = ids.map((id) => ({ owner, id }));
  if (owner === "income") return { data: own, error: null };
  const query = supabase.from("expenses").select("id, stock_document_id");
  const { data, error } =
    owner === "document"
      ? await query.in("stock_document_id", ids)
      : await query.in("id", ids).not("stock_document_id", "is", null);
  if (error) return failure(error);
  return {
    data: [
      ...own,
      ...data.map((row) =>
        owner === "document"
          ? { owner: "expense" as const, id: row.id }
          : { owner: "document" as const, id: row.stock_document_id! },
      ),
    ],
    error: null,
  };
}
