import type { ExpenseStatus, ReceiptLineKind } from "@/lib/domain";
import { parseVND } from "@/lib/format";
import {
  itemAmount,
  itemsTotal,
  parseItems,
  type LineItem,
} from "@/lib/finance/items";
import { isIsoDate } from "@/lib/finance/period";
import type { FinanceCatalogs, Option } from "@/lib/finance/types";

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

/**
 * The id that the form chose for a new record (ADR 0010). Saving the same
 * form again sends the same id, so the database refuses a second copy.
 */
export const requestIdOf = (formData: FormData) =>
  optionalId(formData, "request_id");

/** One id per record of the same form, always the same for the same request. */
export function recordIds(requestId: string, count: number): string[] {
  const start = parseInt(requestId.slice(-8), 16);
  return Array.from(
    { length: count },
    (_, i) =>
      requestId.slice(0, -8) +
      ((start + i) % 2 ** 32).toString(16).padStart(8, "0"),
  );
}

function readAmount(value: string): number | null {
  const amount = parseVND(value);
  return amount !== null && amount > 0 && amount <= MAX_AMOUNT ? amount : null;
}

/**
 * What a record comes to: the total of its items when it lists them (FR-E06, FR-F25),
 * else the amount as typed. The total that a form shows is never trusted.
 */
function readMoney(formData: FormData): {
  amount: number | null;
  items: LineItem[];
  errors: { items?: string; amount?: string };
} {
  // Sent only when the person lists the items.
  const list = text(formData, "items");
  if (!list) {
    const amount = readAmount(text(formData, "amount"));
    return {
      amount,
      items: [],
      errors: amount === null ? { amount: "Nhập số tiền lớn hơn 0." } : {},
    };
  }
  const { items = [], error } = parseItems(list);
  const amount = readAmount(String(itemsTotal(items)));
  if (error) return { amount, items, errors: { items: error } };
  return {
    amount,
    items,
    errors:
      amount === null ? { items: "Tổng tiền các món phải lớn hơn 0." } : {},
  };
}

function result<T, K extends string>(
  data: T,
  errors: FieldErrors<K>,
): Parsed<T, K> {
  return Object.keys(errors).length > 0 ? { errors } : { data };
}

/** A new income or expense starts as cash, from or into the cash fund (FR-F18). */
export function cashDefaults({
  paymentMethods,
}: Pick<FinanceCatalogs, "paymentMethods">) {
  const cash = paymentMethods.find((method) => method.kind === "cash");
  return {
    payment_method_id: cash?.id,
    account_id: cash?.default_account_id ?? undefined,
  };
}

/** What a list with one entry leaves no choice about, as in the book of the fish. */
export const onlyOne = (options: Option[]): string | undefined =>
  options.length === 1 ? options[0].id : undefined;

// ---------------------------------------------------------------- Receipt lines

export const RECEIPT_LINE_KINDS: ReceiptLineKind[] = [
  "room",
  "service",
  "discount",
  "other",
];

export type ReceiptLine = {
  kind: ReceiptLineKind;
  description: string;
  quantity: number;
  unit_price: number;
};

/** Quantity × price in whole VND; a discount is negative. */
export function lineAmount(
  line: Pick<ReceiptLine, "kind" | "quantity" | "unit_price">,
): number {
  const amount = itemAmount(line);
  return line.kind === "discount" ? -amount : amount;
}

export function linesTotal(lines: ReceiptLine[]): number {
  return lines.reduce((sum, line) => sum + lineAmount(line), 0);
}

// ---------------------------------------------------------------- Incomes

export type IncomeInput = {
  id: string | null;
  income_date: string;
  category_id: string;
  /** Always the total of the items when there are any (FR-F25). */
  amount: number;
  items: LineItem[];
  payment_method_id: string;
  account_id: string;
  description: string;
};

export type IncomeField =
  | "income_date"
  | "category_id"
  | "amount"
  | "items"
  | "payment_method_id"
  | "account_id"
  | "description";

export function parseIncome(
  formData: FormData,
): Parsed<IncomeInput, IncomeField> {
  const { amount, items, errors: money } = readMoney(formData);
  const errors: FieldErrors<IncomeField> = { ...money };
  const income_date = text(formData, "income_date");
  const category_id = optionalId(formData, "category_id");
  const payment_method_id = optionalId(formData, "payment_method_id");
  const account_id = optionalId(formData, "account_id");
  // A list of items says enough: the form then sends what to call it (describeSale).
  const description =
    text(formData, "description") || text(formData, "default_description");

  if (!isIsoDate(income_date)) errors.income_date = "Chọn ngày thu.";
  if (!category_id) errors.category_id = "Chọn nguồn thu.";
  if (!payment_method_id) errors.payment_method_id = "Chọn phương thức.";
  if (!account_id) errors.account_id = "Chọn quỹ nhận tiền.";
  if (!description) errors.description = "Nhập diễn giải.";

  return result(
    {
      id: optionalId(formData, "id"),
      income_date,
      category_id: category_id ?? "",
      amount: amount ?? 0,
      items,
      payment_method_id: payment_method_id ?? "",
      account_id: account_id ?? "",
      description,
    },
    errors,
  );
}

/** One income source of a receipt that mixes several, e.g. room and food. */
export type IncomePart = {
  category_id: string;
  amount: number;
  description: string;
  /** What was sold; left out when only the amount is known (FR-F25). */
  items?: LineItem[];
};

const MAX_INCOME_PARTS = 10;

/**
 * A receipt split by income source (FR-F09): the date, payment method and
 * account are shared, and "parts" holds one JSON row per income to record.
 */
export function parseIncomeParts(
  formData: FormData,
): Parsed<Array<Omit<IncomeInput, "id">>, IncomeField | "parts"> {
  let raw: unknown;
  try {
    raw = JSON.parse(text(formData, "parts"));
  } catch {
    raw = null;
  }
  if (!Array.isArray(raw) || raw.length === 0) {
    return { errors: { parts: "Thêm ít nhất một nguồn thu." } };
  }
  if (raw.length > MAX_INCOME_PARTS) {
    return { errors: { parts: `Tối đa ${MAX_INCOME_PARTS} nguồn thu.` } };
  }

  const errors: FieldErrors<IncomeField | "parts"> = {};
  const incomes: Array<Omit<IncomeInput, "id">> = [];
  raw.forEach((item, index) => {
    const row = (item ?? {}) as Record<string, unknown>;
    const one = new FormData();
    for (const name of ["income_date", "payment_method_id", "account_id"]) {
      one.set(name, text(formData, name));
    }
    for (const name of [
      "category_id",
      "amount",
      "description",
      "default_description",
    ]) {
      one.set(name, String(row[name] ?? ""));
    }
    if (Array.isArray(row.items)) one.set("items", JSON.stringify(row.items));
    const parsed = parseIncome(one);
    if (parsed.errors) {
      const { category_id, amount, items, description, ...shared } =
        parsed.errors;
      Object.assign(errors, shared);
      const own = category_id ?? items ?? amount ?? description;
      if (own) errors.parts ??= `Khoản ${index + 1}: ${own}`;
      return;
    }
    const { id: _id, ...values } = parsed.data;
    void _id;
    incomes.push(values);
  });
  return result(incomes, errors);
}

// ---------------------------------------------------------------- Expenses

/** An expense is written down first, or already paid; nobody approves it. */
export const EDITABLE_EXPENSE_STATUSES = [
  "draft",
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
  /** Always the total of the items when there are any (FR-E06). */
  amount: number;
  items: LineItem[];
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
  | "items"
  | "status"
  | "account_id";

export function parseExpense(
  formData: FormData,
): Parsed<ExpenseInput, ExpenseField> {
  const { amount, items, errors: money } = readMoney(formData);
  const errors: FieldErrors<ExpenseField> = { ...money };
  const expense_date = text(formData, "expense_date");
  const category_id = optionalId(formData, "category_id");
  const department_id = optionalId(formData, "department_id");
  const description = text(formData, "description");
  const status = text(formData, "status") as EditableExpenseStatus;
  const account_id = optionalId(formData, "account_id");

  if (!isIsoDate(expense_date)) errors.expense_date = "Chọn ngày chi.";
  if (!category_id) errors.category_id = "Chọn hạng mục.";
  if (!department_id) errors.department_id = "Chọn bộ phận.";
  if (!description) errors.description = "Nhập nội dung chi.";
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
      items,
      status,
      account_id,
      payment_method_id: optionalId(formData, "payment_method_id"),
    },
    errors,
  );
}

// ---------------------------------------------------------------- Deleting

/** Ids sent to a delete, without repeats; null when any is not an id. */
export function parseIds(ids: unknown): string[] | null {
  if (!Array.isArray(ids) || ids.length === 0) return null;
  if (!ids.every((id) => typeof id === "string" && UUID.test(id))) return null;
  return [...new Set(ids as string[])];
}
