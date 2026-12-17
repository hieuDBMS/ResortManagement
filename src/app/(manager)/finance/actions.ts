"use server";

import { revalidatePath } from "next/cache";

import { financeErrorMessage, NO_PERMISSION } from "@/lib/finance/errors";
import {
  parseExpense,
  parseIncome,
  parseInvoice,
  parseReason,
  type FieldErrors,
} from "@/lib/finance/forms";
import { createClient } from "@/lib/supabase/server";

/**
 * Writes for invoices, incomes and expenses (FR-BL02–BL04, FR-F03, FR-F06,
 * FR-E02, FR-E04, FR-E05). Each action checks the caller is a manager,
 * validates the form, then writes with the caller's own session, so row
 * level security and the database rules check the write again.
 * "Xóa" cancels a record with a reason; nothing is deleted (NFR-07).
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
  message: "Không tìm thấy chứng từ, hoặc chứng từ đã bị hủy. Tải lại trang.",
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

// ---------------------------------------------------------------- Invoices

export async function saveInvoice(formData: FormData): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION };

  const parsed = parseInvoice(formData);
  if (parsed.errors) return { errors: parsed.errors };
  const { lines, ...header } = parsed.data;

  const { data, error } = await supabase.rpc("save_invoice", {
    p_invoice: header,
    p_lines: lines,
  });
  if (error) return { message: financeErrorMessage(error) };

  refreshFinanceScreens();
  return {
    ok: true,
    id: String(data),
    message: header.id ? "Đã lưu hóa đơn." : "Đã lập hóa đơn.",
  };
}

export async function voidInvoice(formData: FormData): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION };
  const parsed = parseReason(formData);
  if (parsed.errors) return { errors: parsed.errors };

  const result = await supabase
    .from("invoices")
    .update({ void_reason: parsed.data.reason })
    .eq("id", parsed.data.id)
    .is("voided_at", null)
    .select("id");
  return savedOne(result, "Đã hủy hóa đơn.");
}

// ---------------------------------------------------------------- Incomes

/** Records an income by hand, or a payment when invoice_id is set (FR-BL04). */
export async function saveIncome(formData: FormData): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION };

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

  return savedOne(
    result,
    id
      ? "Đã lưu khoản thu."
      : values.invoice_id
        ? "Đã ghi nhận thanh toán."
        : "Đã ghi khoản thu.",
  );
}

export async function voidIncome(formData: FormData): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION };
  const parsed = parseReason(formData);
  if (parsed.errors) return { errors: parsed.errors };

  const result = await supabase
    .from("incomes")
    .update({ void_reason: parsed.data.reason })
    .eq("id", parsed.data.id)
    .is("voided_at", null)
    .select("id");
  return savedOne(result, "Đã hủy khoản thu.");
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

export async function voidExpense(formData: FormData): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION };
  const parsed = parseReason(formData);
  if (parsed.errors) return { errors: parsed.errors };

  const result = await supabase
    .from("expenses")
    .update({ void_reason: parsed.data.reason })
    .eq("id", parsed.data.id)
    .neq("status", "void")
    .select("id");
  return savedOne(result, "Đã hủy khoản chi.");
}

/** A manager approves an expense waiting for approval (FR-E04). */
export async function approveExpense(formData: FormData): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION };
  const id = String(formData.get("id") ?? "");

  const result = await supabase
    .from("expenses")
    .update({ status: "approved" })
    .eq("id", id)
    .eq("status", "pending_approval")
    .select("id");
  return savedOne(result, "Đã duyệt khoản chi.");
}

export async function rejectExpense(formData: FormData): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return { message: NO_PERMISSION };
  const parsed = parseReason(formData);
  if (parsed.errors) return { errors: parsed.errors };

  const result = await supabase
    .from("expenses")
    .update({ status: "rejected", reject_reason: parsed.data.reason })
    .eq("id", parsed.data.id)
    .eq("status", "pending_approval")
    .select("id");
  return savedOne(result, "Đã từ chối khoản chi.");
}
