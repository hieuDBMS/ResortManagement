"use server";

import { revalidatePath } from "next/cache";

import { financeErrorMessage, NO_PERMISSION } from "@/lib/finance/errors";
import {
  parseExpense,
  parseIncome,
  parseIds,
  parseIncomeParts,
  type FieldErrors,
} from "@/lib/finance/forms";
import { createClient } from "@/lib/supabase/server";

/**
 * Writes for incomes and expenses (FR-F03, FR-F06,
 * FR-E02, FR-E05). Each action checks the caller is a manager,
 * validates the form, then writes with the caller's own session, so row
 * level security and the database rules check the write again.
 * "Xóa" deletes records for good; only the audit log keeps them (NFR-07).
 */

export type FormState = {
  ok?: boolean;
  message?: string;
  errors?: FieldErrors<string>;
  /** Id of the saved record. */
  id?: string;
};

type Client = Awaited<ReturnType<typeof createClient>>;

async function managerClient(): Promise<Client | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("is_manager");
  return data === true ? supabase : null;
}

/** Every finance figure (lists, report, dashboard, balances) reads the same rows. */
function refreshFinanceScreens() {
  revalidatePath("/", "layout");
}

const NOT_FOUND: FormState = {
  message: "Không tìm thấy chứng từ, hoặc chứng từ đã bị xóa. Tải lại trang.",
};

/** An update that RLS or a filter turned into a no-op returns no rows. */
function savedOne(
  result: { data: unknown; error: Parameters<typeof financeErrorMessage>[0] },
  message: string,
): FormState {
  if (result.error) return { message: financeErrorMessage(result.error) };
  const rows = result.data as Array<{ id: string }> | null;
  if (!rows || rows.length !== 1) return NOT_FOUND;
  refreshFinanceScreens();
  return { ok: true, id: rows[0].id, message };
}

/** Ids per DELETE: they travel in the URL, which has a length limit. */
const DELETE_BATCH = 100;

/** Deletes one or more records for good (FR-F12). */
async function deleteRecords(
  table: "incomes" | "expenses",
  ids: string[],
  noun: string,
): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION };
  const wanted = parseIds(ids);
  if (!wanted) return { message: "Chọn ít nhất một khoản để xóa." };

  let deleted = 0;
  for (let i = 0; i < wanted.length; i += DELETE_BATCH) {
    const { data, error } = await supabase
      .from(table)
      .delete()
      .in("id", wanted.slice(i, i + DELETE_BATCH))
      .select("id");
    if (error) {
      const message = financeErrorMessage(error);
      if (deleted === 0) return { message };
      refreshFinanceScreens();
      return { message: `Mới xóa được ${deleted} ${noun}. ${message}` };
    }
    deleted += data.length;
  }

  if (deleted === 0) return NOT_FOUND;
  refreshFinanceScreens();
  const missing = wanted.length - deleted;
  return {
    ok: true,
    message:
      `Đã xóa ${deleted} ${noun}.` +
      (missing > 0 ? ` ${missing} khoản đã không còn từ trước.` : ""),
  };
}

// ---------------------------------------------------------------- Incomes

/**
 * Records an income (FR-F03).
 * A new income with "parts" is recorded as one income per source (FR-F09).
 */
export async function saveIncome(formData: FormData): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION };
  if (formData.has("parts") && !formData.get("id")) {
    return saveIncomeParts(supabase, formData);
  }

  const parsed = parseIncome(formData);
  if (parsed.errors) return { errors: parsed.errors };
  const { id, ...values } = parsed.data;

  const result = id
    ? await supabase
        .from("incomes")
        .update(values)
        .eq("id", id)
        .is("voided_at", null)
        .select("id")
    : await supabase.from("incomes").insert(values).select("id");

  return savedOne(result, id ? "Đã lưu khoản thu." : "Đã ghi khoản thu.");
}

/** One INSERT statement, so either every part is saved or none is. */
async function saveIncomeParts(
  supabase: Client,
  formData: FormData,
): Promise<FormState> {
  const parsed = parseIncomeParts(formData);
  if (parsed.errors) return { errors: parsed.errors };

  const { data, error } = await supabase
    .from("incomes")
    .insert(parsed.data)
    .select("id");
  if (error) return { message: financeErrorMessage(error) };
  refreshFinanceScreens();
  return {
    ok: true,
    id: data[0]?.id,
    message: `Đã ghi ${parsed.data.length} khoản thu.`,
  };
}

export async function deleteIncomes(ids: string[]): Promise<FormState> {
  return deleteRecords("incomes", ids, "khoản thu");
}

// ---------------------------------------------------------------- Expenses

export async function saveExpense(formData: FormData): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION };

  const parsed = parseExpense(formData);
  if (parsed.errors) return { errors: parsed.errors };
  const { id, supplier_name, ...rest } = parsed.data;
  const values = { ...rest, supplier_name: supplier_name || null };

  const result = id
    ? await supabase
        .from("expenses")
        .update(values)
        .eq("id", id)
        .neq("status", "void")
        .select("id")
    : await supabase.from("expenses").insert(values).select("id");

  return savedOne(result, id ? "Đã lưu khoản chi." : "Đã tạo khoản chi.");
}

export async function deleteExpenses(ids: string[]): Promise<FormState> {
  return deleteRecords("expenses", ids, "khoản chi");
}
