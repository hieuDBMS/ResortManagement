import type { FieldErrors } from "@/lib/finance/forms";
import { isIsoDate } from "@/lib/finance/period";
import { parseStockQuantity } from "@/lib/inventory/stock";
import {
  DOCUMENT_TYPES,
  ISSUE_REASONS,
  RECEIPT_REASONS,
  type ItemUnit,
  type StockDocumentType,
} from "@/lib/inventory/types";

/**
 * Reads and checks the inventory forms. The database checks the same rules
 * again (inventory migration); these name the field that is wrong.
 */

type Parsed<T> =
  | { data: T; errors?: undefined }
  | { data?: undefined; errors: FieldErrors<string> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_AMOUNT = 100_000_000_000;
export const MAX_LINES = 100;
/** Without an expense, whose items are what limits it: opening stock from Excel. */
export const MAX_PLAIN_LINES = 300;
/** A stock count lists every item of a warehouse. */
export const MAX_COUNT_LINES = 1000;

const text = (formData: FormData, name: string) =>
  String(formData.get(name) ?? "").trim();
const idOf = (value: unknown) =>
  typeof value === "string" && UUID.test(value) ? value : null;

const result = <T>(data: T, errors: FieldErrors<string>): Parsed<T> =>
  Object.keys(errors).length > 0 ? { errors } : { data };

function readJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- Items

export function parseItem(formData: FormData) {
  const errors: FieldErrors<string> = {};
  const name = text(formData, "name");
  const base_unit = text(formData, "base_unit");
  const category_id = idOf(text(formData, "category_id"));
  const min_stock = parseStockQuantity(text(formData, "min_stock") || "0");

  if (!name) errors.name = "Nhập tên mặt hàng.";
  if (!base_unit) errors.base_unit = "Nhập đơn vị, ví dụ: lon, kg.";
  if (!category_id) errors.category_id = "Chọn nhóm hàng.";
  if (min_stock === null) errors.min_stock = "Nhập số từ 0 trở lên.";

  const units: ItemUnit[] = [];
  const raw = readJson(text(formData, "units") || "[]");
  for (const value of Array.isArray(raw) ? raw : []) {
    const row = (value ?? {}) as Record<string, unknown>;
    const unit = String(row.name ?? "").trim();
    const factor = parseStockQuantity(String(row.factor ?? ""));
    if (!unit && !row.factor) continue;
    if (!unit || !factor) {
      errors.units = "Mỗi đơn vị mua cần tên và số lượng quy đổi lớn hơn 0.";
      break;
    }
    const taken = [base_unit, ...units.map((u) => u.name)];
    if (taken.some((n) => n.toLowerCase() === unit.toLowerCase())) {
      errors.units = `Đơn vị "${unit}" bị trùng.`;
      break;
    }
    units.push({ name: unit.slice(0, 20), factor });
  }

  return result(
    {
      id: idOf(text(formData, "id")),
      sku: text(formData, "sku").slice(0, 40),
      name: name.slice(0, 200),
      category_id: category_id ?? "",
      base_unit: base_unit.slice(0, 20),
      units,
      min_stock: min_stock ?? 0,
      track_expiry: formData.get("track_expiry") === "on",
      note: text(formData, "note") || null,
      is_active: formData.get("inactive") !== "on",
    },
    errors,
  );
}

// ---------------------------------------------------------------- Suppliers

export function parseSupplier(formData: FormData) {
  const errors: FieldErrors<string> = {};
  const name = text(formData, "name");
  const email = text(formData, "email");
  const tax_code = text(formData, "tax_code").replace(/\s/g, "");
  const terms = text(formData, "payment_terms_days");

  if (!name) errors.name = "Nhập tên nhà cung cấp.";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = "Email không hợp lệ.";
  }
  if (tax_code && !/^(\d{10}(-?\d{3})?|\d{12})$/.test(tax_code)) {
    errors.tax_code = "Mã số thuế có 10, 12 hoặc 13 chữ số.";
  }
  if (terms && (!/^\d+$/.test(terms) || Number(terms) > 365)) {
    errors.payment_terms_days = "Nhập số ngày từ 0 đến 365.";
  }

  return result(
    {
      id: idOf(text(formData, "id")),
      name: name.slice(0, 200),
      tax_code: tax_code || null,
      contact_name: text(formData, "contact_name") || null,
      phone: text(formData, "phone") || null,
      email: email || null,
      address: text(formData, "address") || null,
      payment_terms_days: terms ? Number(terms) : null,
      note: text(formData, "note") || null,
      is_active: formData.get("inactive") !== "on",
    },
    errors,
  );
}

// ---------------------------------------------------------------- Documents

export type SentLine = {
  item_id: string;
  unit: string;
  /** As typed: "1,5". */
  quantity: string;
  amount?: number | null;
  lot_no?: string | null;
  expiry_date?: string | null;
  booked?: number;
  /** Name for messages. */
  name?: string;
};

/** How the money of a purchase is written down: not at all, owed or paid. */
export type PaymentChoice = "none" | "draft" | "paid";

export type SentDocument = {
  id: string;
  /** Id of the document that this one is the corrected version of (FR-I11). */
  replaces?: string;
  type: StockDocumentType;
  doc_date: string;
  warehouse_id: string;
  to_warehouse_id?: string;
  supplier_id?: string;
  department_id?: string;
  reason?: string;
  note?: string;
  lines: SentLine[];
  payment?: PaymentChoice;
  expense_category_id?: string;
  expense_department_id?: string;
  account_id?: string;
  payment_method_id?: string;
};

const QUANTITY_ERROR: Record<StockDocumentType, string> = {
  // The items of an expense have two decimals at most (FR-E06).
  receipt: "số lượng phải lớn hơn 0, tối đa 2 số lẻ.",
  issue: "số lượng phải lớn hơn 0.",
  transfer: "số lượng phải lớn hơn 0.",
  count: "nhập số đếm được, từ 0 trở lên.",
};

/** One line, and what is wrong with it. */
function parseLine(line: Partial<SentLine> | null, type: StockDocumentType) {
  const problems: string[] = [];
  const item_id = idOf(line?.item_id);
  const quantity = parseStockQuantity(
    String(line?.quantity ?? ""),
    type === "receipt" ? 2 : 3,
  );
  const expiry_date = line?.expiry_date || null;
  const amount = line?.amount ?? NaN;

  if (!item_id) problems.push("chọn mặt hàng.");
  if (quantity === null || (quantity === 0 && type !== "count")) {
    problems.push(QUANTITY_ERROR[type]);
  }
  if (expiry_date && !isIsoDate(expiry_date)) {
    problems.push("hạn sử dụng không đúng.");
  }
  if (
    type === "receipt" &&
    (!Number.isInteger(amount) || amount < 0 || amount > MAX_AMOUNT)
  ) {
    problems.push("nhập giá, hoặc 0 nếu hàng tặng.");
  }
  if (type === "count" && typeof line?.booked !== "number") {
    problems.push("tải lại trang rồi đếm lại.");
  }
  return {
    problem: problems[0],
    line: {
      item_id,
      unit: String(line?.unit ?? "").trim(),
      quantity,
      lot_no:
        String(line?.lot_no ?? "")
          .trim()
          .slice(0, 60) || null,
      expiry_date,
      ...(type === "receipt" ? { amount } : {}),
      ...(type === "count" ? { booked: line?.booked } : {}),
    },
  };
}

/** Checks a document sent by its form; `data` is what the database function takes. */
export function parseDocument(json: string, today: string) {
  const errors: FieldErrors<string> = {};
  const raw = (readJson(json) ?? {}) as Partial<SentDocument>;
  const type = raw.type as StockDocumentType;
  const id = idOf(raw.id);
  if (!id || !DOCUMENT_TYPES.includes(type)) {
    return { errors: { form: "Biểu mẫu bị lỗi. Tải lại trang rồi thử lại." } };
  }

  const doc_date = type === "count" ? today : String(raw.doc_date ?? "");
  const warehouse_id = idOf(raw.warehouse_id);
  const to_warehouse_id =
    type === "transfer" ? idOf(raw.to_warehouse_id) : null;
  const note = String(raw.note ?? "")
    .trim()
    .slice(0, 500);
  const reasons: Record<string, string> | null =
    type === "receipt"
      ? RECEIPT_REASONS
      : type === "issue"
        ? ISSUE_REASONS
        : null;
  const reason = reasons ? String(raw.reason ?? "") : null;
  const department_id =
    type === "issue" || reason === "return" ? idOf(raw.department_id) : null;
  const supplier_id =
    reason === "purchase" || reason === "supplier_return"
      ? idOf(raw.supplier_id)
      : null;

  if (!isIsoDate(doc_date)) errors.doc_date = "Chọn ngày của phiếu.";
  else if (doc_date > today) errors.doc_date = "Ngày không được sau hôm nay.";
  if (!warehouse_id) errors.warehouse_id = "Chọn kho.";
  if (type === "transfer") {
    if (!to_warehouse_id) errors.to_warehouse_id = "Chọn kho nhận.";
    else if (to_warehouse_id === warehouse_id) {
      errors.to_warehouse_id = "Kho nhận phải khác kho xuất.";
    }
  }
  if (reasons && !Object.hasOwn(reasons, reason!)) {
    errors.reason = "Chọn lý do.";
  }
  if (reason === "other" && !note) errors.note = "Ghi rõ lý do.";
  if (reason === "use" && !department_id) {
    errors.department_id = "Chọn bộ phận nhận hàng.";
  }

  const sent = Array.isArray(raw.lines) ? raw.lines : [];
  const payment = raw.payment ?? "none";
  const withExpense =
    type === "receipt" && reason === "purchase" && payment !== "none";
  const max =
    type === "count"
      ? MAX_COUNT_LINES
      : withExpense
        ? MAX_LINES
        : MAX_PLAIN_LINES;
  if (sent.length === 0) {
    errors.lines =
      type === "count"
        ? "Nhập số đếm được của ít nhất một mặt hàng."
        : "Thêm ít nhất một mặt hàng.";
  } else if (sent.length > max) {
    errors.lines = `Tối đa ${max} dòng.`;
  }
  const lines = sent.map((value, index) => {
    const { line, problem } = parseLine(value, type);
    if (problem) {
      const name = value?.name ? `"${value.name}"` : `Dòng ${index + 1}`;
      errors.lines ??= `${name}: ${problem}`;
    }
    return line;
  });

  let expense = null;
  if (withExpense) {
    const category_id = idOf(raw.expense_category_id);
    const expense_department = idOf(raw.expense_department_id);
    const account_id = idOf(raw.account_id);
    if (!category_id) errors.expense_category_id = "Chọn hạng mục chi.";
    if (!expense_department) errors.expense_department_id = "Chọn bộ phận.";
    if (payment === "paid" && !account_id) {
      errors.account_id = "Chọn quỹ chi tiền.";
    }
    if (payment === "draft" && !supplier_id) {
      errors.supplier_id = "Chọn nhà cung cấp để theo dõi tiền còn nợ.";
    }
    if (!lines.some((line) => (line.amount ?? 0) > 0)) {
      errors.lines ??= "Phiếu chưa có tiền hàng nên không ghi được khoản chi.";
    }
    expense = {
      status: payment === "paid" ? "paid" : "draft",
      category_id,
      department_id: expense_department,
      account_id,
      payment_method_id: idOf(raw.payment_method_id),
    };
  }

  return result(
    {
      id,
      replaces: idOf(raw.replaces),
      type,
      doc_date,
      warehouse_id,
      to_warehouse_id,
      supplier_id,
      department_id,
      reason,
      note,
      lines,
      expense,
    },
    errors,
  );
}
