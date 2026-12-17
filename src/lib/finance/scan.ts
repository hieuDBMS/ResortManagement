import type { InvoiceLineKind } from "@/lib/domain";
import { INVOICE_LINE_KINDS, invoiceTotal } from "@/lib/finance/forms";
import { isIsoDate } from "@/lib/finance/period";
import type { FinanceCatalogs, Option } from "@/lib/finance/types";

/**
 * Reading a photo or PDF of a receipt / invoice into a finance form
 * (FR-F08). The model only suggests values: everything here turns its
 * answer into form defaults that the person checks before saving, and the
 * normal form checks and database rules still apply on save.
 */

export type ScanKind = "expense" | "income" | "invoice";

export const SCAN_KINDS: ScanKind[] = ["expense", "income", "invoice"];

/** Image types the model reads, plus PDF (e-invoices). */
export const SCAN_MEDIA_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
] as const;

export type ScanMediaType = (typeof SCAN_MEDIA_TYPES)[number];

/** Upload limit; photos are shrunk in the browser well below this. */
export const SCAN_MAX_BYTES = 4 * 1024 * 1024;

const MAX_AMOUNT = 100_000_000_000;
const MAX_LINES = 30;

/** What the model is asked to return (see scanSchema). */
export type RawScan = {
  readable: boolean;
  document_date: string;
  seller_name: string;
  buyer_name: string;
  document_number: string;
  total_amount: number;
  summary: string;
  category: string;
  department: string;
  payment_method: string;
  lines: Array<{
    kind: string;
    description: string;
    quantity: number;
    unit_price: number;
  }>;
  warnings: string[];
};

const names = (options: Option[]) => options.map((option) => option.name);

/** Category list the model may pick from for this kind of form. */
function categoriesFor(kind: ScanKind, catalogs: FinanceCatalogs) {
  return kind === "income"
    ? catalogs.incomeCategories
    : kind === "expense"
      ? catalogs.expenseCategories
      : [];
}

/**
 * JSON schema for structured output. Every field is required and "" / 0
 * mean "not on the document", so the answer always has the same shape.
 */
export function scanSchema(kind: ScanKind, catalogs: FinanceCatalogs) {
  const choice = (options: string[]) => ({
    type: "string",
    enum: ["", ...options],
  });
  return {
    type: "object",
    additionalProperties: false,
    required: [
      "readable",
      "document_date",
      "seller_name",
      "buyer_name",
      "document_number",
      "total_amount",
      "summary",
      "category",
      "department",
      "payment_method",
      "lines",
      "warnings",
    ],
    properties: {
      readable: { type: "boolean" },
      document_date: { type: "string" },
      seller_name: { type: "string" },
      buyer_name: { type: "string" },
      document_number: { type: "string" },
      total_amount: { type: "integer" },
      summary: { type: "string" },
      category: choice(names(categoriesFor(kind, catalogs))),
      department: choice(kind === "expense" ? names(catalogs.departments) : []),
      payment_method: choice(names(catalogs.paymentMethods)),
      lines: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["kind", "description", "quantity", "unit_price"],
          properties: {
            kind: { type: "string", enum: INVOICE_LINE_KINDS },
            description: { type: "string" },
            quantity: { type: "number" },
            unit_price: { type: "integer" },
          },
        },
      },
      warnings: { type: "array", items: { type: "string" } },
    },
  };
}

const PURPOSE: Record<ScanKind, string> = {
  expense:
    "một khoản CHI của resort (hóa đơn mua hàng, biên lai, phiếu thu của nhà cung cấp). Người bán là nhà cung cấp.",
  income:
    "một khoản THU của resort (biên lai, phiếu thu, hóa đơn bán hàng của resort, sao kê / ảnh chuyển khoản tiền vào).",
  invoice:
    "một HÓA ĐƠN resort lập cho khách (tiền phòng, dịch vụ, giảm giá). Người mua là khách.",
};

/** Instructions for the model. Stable text first so it can be cached. */
export function scanPrompt(kind: ScanKind, today: string): string {
  return [
    `Bạn đọc ảnh hoặc PDF chứng từ để nhập ${PURPOSE[kind]}`,
    'Chỉ ghi những gì thấy trên chứng từ; không đoán số liệu. Trường nào không có thì để chuỗi rỗng "" hoặc 0.',
    "- readable: false nếu đây không phải hóa đơn / biên lai hoặc không đọc được số tiền.",
    "- document_date: ngày trên chứng từ, dạng YYYY-MM-DD (ngày/tháng/năm kiểu Việt Nam: 05/12/2026 là 2026-12-05).",
    "- total_amount: tổng tiền phải trả cuối cùng (sau thuế, chiết khấu), bằng đồng, số nguyên. Ở Việt Nam dấu chấm thường là dấu phân cách hàng nghìn: 1.250.000 là 1250000.",
    '- summary: mô tả ngắn bằng tiếng Việt (tối đa 120 ký tự), ví dụ "Mua hải sản cho nhà hàng".',
    '- category, department, payment_method: chọn đúng một giá trị trong danh sách cho phép nếu chứng từ cho thấy rõ; nếu không chắc thì để "".',
    "- lines: các dòng hàng / dịch vụ (tối đa 30). kind: room (tiền phòng), service (dịch vụ, hàng hóa), discount (giảm giá, unit_price là số dương), other. unit_price là đơn giá đã gồm thuế nếu chứng từ chỉ ghi giá gồm thuế.",
    "- warnings: ghi chú ngắn bằng tiếng Việt cho chỗ mờ, bị che, hoặc tổng các dòng không khớp tổng tiền.",
    `Hôm nay là ${today}.`,
  ].join("\n");
}

// ---------------------------------------------------------------- Normalising the answer

/** Form values filled from a scan; any field may be missing. */
export type ScanResult = {
  kind: ScanKind;
  date?: string;
  amount?: number;
  description?: string;
  supplier_name?: string;
  guest_name?: string;
  booking_code?: string;
  note?: string;
  category_id?: string;
  department_id?: string;
  payment_method_id?: string;
  account_id?: string;
  lines: Array<{
    kind: InvoiceLineKind;
    description: string;
    quantity: number;
    unit_price: number;
  }>;
  warnings: string[];
};

const clean = (value: unknown, max = 200) =>
  typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, max)
    : "";

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();

/** Id of the option with this name (accents and case ignored). */
export function matchOption(
  options: Option[],
  name: unknown,
): string | undefined {
  const wanted = fold(clean(name));
  if (!wanted) return undefined;
  return options.find((option) => fold(option.name) === wanted)?.id;
}

function readAmount(value: unknown): number | undefined {
  const amount = typeof value === "number" ? Math.round(value) : NaN;
  return amount > 0 && amount <= MAX_AMOUNT ? amount : undefined;
}

/** A real calendar date not far in the future (a misread year is common). */
function readDate(value: unknown, today: string): string | undefined {
  const date = clean(value, 10);
  if (!isIsoDate(date)) return undefined;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return undefined;
  if (parsed.toISOString().slice(0, 10) !== date) return undefined;
  const limit = new Date(`${today}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + 31);
  if (parsed > limit || date < "2000-01-01") return undefined;
  return date;
}

function readLines(raw: unknown): ScanResult["lines"] {
  if (!Array.isArray(raw)) return [];
  const lines: ScanResult["lines"] = [];
  for (const item of raw.slice(0, MAX_LINES)) {
    const row = (item ?? {}) as Record<string, unknown>;
    const kind = INVOICE_LINE_KINDS.includes(row.kind as InvoiceLineKind)
      ? (row.kind as InvoiceLineKind)
      : "other";
    const description = clean(row.description);
    const quantity =
      typeof row.quantity === "number" &&
      row.quantity > 0 &&
      row.quantity <= 10_000
        ? Math.round(row.quantity * 100) / 100
        : 1;
    const price =
      typeof row.unit_price === "number"
        ? Math.abs(Math.round(row.unit_price))
        : NaN;
    if (!description || !(price >= 0) || price > MAX_AMOUNT) continue;
    lines.push({ kind, description, quantity, unit_price: price });
  }
  return lines;
}

const NOT_READABLE =
  "Không đọc được hóa đơn từ ảnh này. Hãy chụp lại rõ hơn, đủ sáng và thẳng, hoặc nhập tay.";

/**
 * Turns the model's answer into form defaults. Anything that does not pass
 * a check is left out (and the person fills it in), never guessed.
 */
export function normalizeScan(
  raw: unknown,
  kind: ScanKind,
  catalogs: FinanceCatalogs,
  today: string,
):
  | { data: ScanResult; error?: undefined }
  | { data?: undefined; error: string } {
  if (!raw || typeof raw !== "object") return { error: NOT_READABLE };
  const scan = raw as Partial<RawScan>;
  const warnings = Array.isArray(scan.warnings)
    ? scan.warnings
        .map((w) => clean(w))
        .filter(Boolean)
        .slice(0, 5)
    : [];

  const amount = readAmount(scan.total_amount);
  let lines = readLines(scan.lines);
  if (scan.readable === false || (amount === undefined && lines.length === 0)) {
    return { error: NOT_READABLE };
  }

  const date = readDate(scan.document_date, today);
  if (clean(scan.document_date) && !date) {
    warnings.push("Ngày trên chứng từ không hợp lệ; đã để ngày hôm nay.");
  }

  const seller = clean(scan.seller_name, 120);
  const buyer = clean(scan.buyer_name, 120);
  const number = clean(scan.document_number, 40);
  const summary = clean(scan.summary, 160);

  const method = catalogs.paymentMethods.find(
    (m) => m.id === matchOption(catalogs.paymentMethods, scan.payment_method),
  );
  const result: ScanResult = {
    kind,
    date: date ?? today,
    amount,
    payment_method_id: method?.id,
    account_id: method?.default_account_id ?? undefined,
    lines: [],
    warnings,
  };

  if (kind === "expense") {
    result.category_id = matchOption(catalogs.expenseCategories, scan.category);
    result.department_id = matchOption(catalogs.departments, scan.department);
    result.supplier_name = seller || undefined;
    result.description =
      [summary || seller, number ? `HĐ ${number}` : ""]
        .filter(Boolean)
        .join(" · ") || undefined;
  } else if (kind === "income") {
    result.category_id = matchOption(catalogs.incomeCategories, scan.category);
    result.description =
      [summary, buyer, number ? `CT ${number}` : ""]
        .filter(Boolean)
        .join(" · ") || undefined;
  } else {
    result.guest_name = buyer || undefined;
    result.note =
      [number ? `Theo chứng từ số ${number}` : "", seller]
        .filter(Boolean)
        .join(" · ") || undefined;
    if (lines.length === 0 && amount !== undefined) {
      lines = [
        {
          kind: "other",
          description: summary || "Theo chứng từ",
          quantity: 1,
          unit_price: amount,
        },
      ];
    }
    result.lines = lines;
  }

  // The lines are a check on the total the model read.
  if (lines.length > 0 && amount !== undefined) {
    const sum = invoiceTotal(lines);
    if (sum !== amount) {
      warnings.push(
        `Tổng các dòng (${sum.toLocaleString("vi-VN")} ₫) khác tổng tiền trên chứng từ (${amount.toLocaleString("vi-VN")} ₫). Kiểm tra lại.`,
      );
    }
  }
  if (result.amount === undefined) {
    result.amount = readAmount(invoiceTotal(lines));
  }

  result.warnings = [...new Set(warnings)];
  return { data: result };
}

// ---------------------------------------------------------------- Form defaults

/** Drops the fields a scan did not find, so they keep the form's own defaults. */
function compact<T extends Record<string, unknown>>(values: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

/** Expense form defaults from a scan. */
export function expenseFieldsFromScan(scan: ScanResult) {
  return compact({
    expense_date: scan.date,
    amount: scan.amount,
    description: scan.description,
    supplier_name: scan.supplier_name,
    category_id: scan.category_id,
    department_id: scan.department_id,
    payment_method_id: scan.payment_method_id,
    account_id: scan.account_id,
  });
}

/** Income form defaults from a scan. */
export function incomeFieldsFromScan(scan: ScanResult) {
  return compact({
    income_date: scan.date,
    amount: scan.amount,
    description: scan.description,
    category_id: scan.category_id,
    payment_method_id: scan.payment_method_id,
    account_id: scan.account_id,
  });
}

/** What the invoice form starts from when it is filled from a scan. */
export type InvoicePrefill = {
  guest_name?: string;
  issued_on?: string;
  note?: string;
  lines: ScanResult["lines"];
};

export function invoicePrefillFromScan(scan: ScanResult): InvoicePrefill {
  return {
    ...compact({
      guest_name: scan.guest_name,
      issued_on: scan.date,
      note: scan.note,
    }),
    lines: scan.lines,
  };
}
