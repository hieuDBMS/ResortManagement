import type { ExpenseStatus, InvoiceLineKind } from "@/lib/domain";
import { parseVND } from "@/lib/format";
import { isIsoDate } from "@/lib/finance/period";

/**
 * Reads and checks the finance forms. The database checks the same rules
 * again (see the finance_core migration); these give the person a clear
 * message next to the field before anything is sent.
 */

export type FieldErrors<K extends string> = Partial<Record<K | "form", string>>;

type Parsed<T, K extends string> =
  | { data: T; errors?: undefined }
  | { data?: undefined; errors: FieldErrors<K> };

const MAX_AMOUNT = 100_000_000_000; // 100 tỷ: anything above is a typo.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const text = (formData: FormData, name: string) =>
  String(formData.get(name) ?? "").trim();

const optionalId = (formData: FormData, name: string) => {
  const value = text(formData, name);
  return UUID.test(value) ? value : null;
};

function readAmount(value: string): number | null {
  const amount = parseVND(value);
  return amount !== null && amount > 0 && amount <= MAX_AMOUNT ? amount : null;
}

function result<T, K extends string>(
  data: T,
  errors: FieldErrors<K>,
): Parsed<T, K> {
  return Object.keys(errors).length > 0 ? { errors } : { data };
}

// ---------------------------------------------------------------- Invoices

export const INVOICE_LINE_KINDS: InvoiceLineKind[] = [
  "room",
  "service",
  "discount",
  "other",
];

export type InvoiceLineInput = {
  kind: InvoiceLineKind;
  description: string;
  quantity: number;
  unit_price: number;
};

export type InvoiceInput = {
  id: string | null;
  issued_on: string;
  guest_name: string;
  booking_code: string;
  note: string;
  lines: InvoiceLineInput[];
};

/** Same formula as invoice_lines.amount in the database. */
export function lineAmount(
  line: Pick<InvoiceLineInput, "kind" | "quantity" | "unit_price">,
): number {
  const amount = Math.round(line.quantity * line.unit_price);
  return line.kind === "discount" ? -amount : amount;
}

export function invoiceTotal(lines: InvoiceLineInput[]): number {
  return lines.reduce((sum, line) => sum + lineAmount(line), 0);
}

type InvoiceField = "issued_on" | "guest_name" | "lines";

/** The invoice form sends its lines as JSON in a hidden "lines" field. */
export function parseInvoice(
  formData: FormData,
): Parsed<InvoiceInput, InvoiceField> {
  const errors: FieldErrors<InvoiceField> = {};
  const issued_on = text(formData, "issued_on");
  const guest_name = text(formData, "guest_name");
  if (!isIsoDate(issued_on)) errors.issued_on = "Chọn ngày lập hóa đơn.";
  if (!guest_name) errors.guest_name = "Nhập tên khách.";

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("lines") ?? "[]"));
  } catch {
    raw = null;
  }
  const lines: InvoiceLineInput[] = [];
  if (!Array.isArray(raw) || raw.length === 0) {
    errors.lines = "Thêm ít nhất một dòng.";
  } else {
    raw.forEach((item, index) => {
      const row = (item ?? {}) as Record<string, unknown>;
      const kind = String(row.kind) as InvoiceLineKind;
      const description = String(row.description ?? "").trim();
      const quantity = Number(row.quantity);
      const unit_price = parseVND(String(row.unit_price ?? ""));
      const n = index + 1;
      if (!INVOICE_LINE_KINDS.includes(kind)) {
        errors.lines ??= `Dòng ${n}: chọn loại.`;
      } else if (!description) {
        errors.lines ??= `Dòng ${n}: nhập nội dung.`;
      } else if (!(quantity > 0) || quantity > 10_000) {
        errors.lines ??= `Dòng ${n}: số lượng phải lớn hơn 0.`;
      } else if (unit_price === null || unit_price > MAX_AMOUNT) {
        errors.lines ??= `Dòng ${n}: đơn giá không hợp lệ.`;
      } else {
        lines.push({
          kind,
          description,
          quantity: Math.round(quantity * 100) / 100,
          unit_price,
        });
      }
    });
    if (!errors.lines && invoiceTotal(lines) <= 0) {
      errors.lines = "Tổng hóa đơn phải lớn hơn 0.";
    }
  }

  return result(
    {
      id: optionalId(formData, "id"),
      issued_on,
      guest_name,
      booking_code: text(formData, "booking_code"),
      note: text(formData, "note"),
      lines,
    },
    errors,
  );
}

// ---------------------------------------------------------------- Incomes

export type IncomeInput = {
  id: string | null;
  income_date: string;
  category_id: string;
  amount: number;
  payment_method_id: string;
  account_id: string;
  invoice_id: string | null;
  description: string;
};

export type IncomeField =
  | "income_date"
  | "category_id"
  | "amount"
  | "payment_method_id"
  | "account_id"
  | "description";

export function parseIncome(
  formData: FormData,
): Parsed<IncomeInput, IncomeField> {
  const errors: FieldErrors<IncomeField> = {};
  const income_date = text(formData, "income_date");
  const category_id = optionalId(formData, "category_id");
  const payment_method_id = optionalId(formData, "payment_method_id");
  const account_id = optionalId(formData, "account_id");
  const amount = readAmount(text(formData, "amount"));
  const description = text(formData, "description");

  if (!isIsoDate(income_date)) errors.income_date = "Chọn ngày thu.";
  if (!category_id) errors.category_id = "Chọn nguồn thu.";
  if (amount === null) errors.amount = "Nhập số tiền lớn hơn 0.";
  if (!payment_method_id) errors.payment_method_id = "Chọn phương thức.";
  if (!account_id) errors.account_id = "Chọn quỹ nhận tiền.";
  if (!description) errors.description = "Nhập diễn giải.";

  return result(
    {
      id: optionalId(formData, "id"),
      income_date,
      category_id: category_id ?? "",
      amount: amount ?? 0,
      payment_method_id: payment_method_id ?? "",
      account_id: account_id ?? "",
      invoice_id: optionalId(formData, "invoice_id"),
      description,
    },
    errors,
  );
}

// ---------------------------------------------------------------- Expenses

/** Statuses a manager can pick in the form; rejecting and cancelling have their own buttons. */
export const EDITABLE_EXPENSE_STATUSES = [
  "draft",
  "pending_approval",
  "approved",
  "paid",
] as const satisfies readonly ExpenseStatus[];

export type EditableExpenseStatus = (typeof EDITABLE_EXPENSE_STATUSES)[number];

export type ExpenseInput = {
  id: string | null;
  expense_date: string;
  category_id: string;
  department_id: string;
  supplier_name: string;
  description: string;
  amount: number;
  status: EditableExpenseStatus;
  account_id: string | null;
  payment_method_id: string | null;
};

export type ExpenseField =
  | "expense_date"
  | "category_id"
  | "department_id"
  | "description"
  | "amount"
  | "status"
  | "account_id";

export function parseExpense(
  formData: FormData,
): Parsed<ExpenseInput, ExpenseField> {
  const errors: FieldErrors<ExpenseField> = {};
  const expense_date = text(formData, "expense_date");
  const category_id = optionalId(formData, "category_id");
  const department_id = optionalId(formData, "department_id");
  const description = text(formData, "description");
  const amount = readAmount(text(formData, "amount"));
  const status = text(formData, "status") as EditableExpenseStatus;
  const account_id = optionalId(formData, "account_id");

  if (!isIsoDate(expense_date)) errors.expense_date = "Chọn ngày chi.";
  if (!category_id) errors.category_id = "Chọn hạng mục.";
  if (!department_id) errors.department_id = "Chọn bộ phận.";
  if (!description) errors.description = "Nhập nội dung chi.";
  if (amount === null) errors.amount = "Nhập số tiền lớn hơn 0.";
  if (!EDITABLE_EXPENSE_STATUSES.includes(status)) {
    errors.status = "Chọn trạng thái.";
  } else if (status === "paid" && !account_id) {
    errors.account_id = "Khoản đã chi phải chọn quỹ chi tiền.";
  }

  return result(
    {
      id: optionalId(formData, "id"),
      expense_date,
      category_id: category_id ?? "",
      department_id: department_id ?? "",
      supplier_name: text(formData, "supplier_name"),
      description,
      amount: amount ?? 0,
      status,
      account_id,
      payment_method_id: optionalId(formData, "payment_method_id"),
    },
    errors,
  );
}

// ---------------------------------------------------------------- Cancel and reject

export const MIN_REASON_LENGTH = 3;

/** The reason typed when cancelling ("xóa") or rejecting a record. */
export function parseReason(
  formData: FormData,
): Parsed<{ id: string; reason: string }, "reason"> {
  const id = optionalId(formData, "id");
  const reason = text(formData, "reason");
  if (!id) return { errors: { form: "Không xác định được chứng từ." } };
  if (reason.length < MIN_REASON_LENGTH) {
    return { errors: { reason: "Nhập lý do (ít nhất 3 ký tự)." } };
  }
  return { data: { id, reason } };
}
