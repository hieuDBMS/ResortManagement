import type { ExpenseStatus, Labelled } from "@/lib/domain";

/** Rows of the inventory tables (migration inventory), as the screens read them. */

export type StockDocumentType = "receipt" | "issue" | "transfer" | "count";

/** A purchase unit: one of it is `factor` of the item's base unit. */
export type ItemUnit = { name: string; factor: number };

export type Item = {
  id: string;
  sku: string;
  name: string;
  category_id: string;
  category: string;
  base_unit: string;
  units: ItemUnit[];
  /** For all warehouses together; 0 when nobody watches it. */
  min_stock: number;
  track_expiry: boolean;
  note: string | null;
  is_active: boolean;
};

export type Balance = {
  item_id: string;
  warehouse_id: string;
  quantity: number;
  /** VND, at the weighted average cost. */
  value: number;
};

export type Lot = {
  item_id: string;
  warehouse_id: string;
  lot_no: string | null;
  expiry_date: string | null;
  quantity: number;
};

export type StockData = { items: Item[]; balances: Balance[]; lots: Lot[] };

export type CatalogEntry = { id: string; name: string; is_active: boolean };
export type ItemCategory = CatalogEntry & {
  expense_category_id: string | null;
};

export type InventoryCatalogs = {
  warehouses: CatalogEntry[];
  categories: ItemCategory[];
};

export type Supplier = {
  id: string;
  name: string;
  tax_code: string | null;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  payment_terms_days: number | null;
  note: string | null;
  is_active: boolean;
  /** Everything received from them, cancelled receipts left out. */
  purchased: number;
  /** Purchases written down as expenses that are not paid yet. */
  owed: number;
  oldest_unpaid: string | null;
};

export type DocumentLine = {
  position: number;
  item_id: string;
  item: string;
  sku: string;
  base_unit: string;
  unit: string;
  factor: number;
  quantity: number;
  /** In the base unit; for a count, counted minus booked. */
  base_quantity: number;
  booked_quantity: number | null;
  value: number;
  lot_no: string | null;
  expiry_date: string | null;
};

export type StockDocument = {
  id: string;
  number: string;
  type: StockDocumentType;
  doc_date: string;
  reason: string | null;
  note: string | null;
  total_value: number;
  /** Deleted, or replaced by a newer version (FR-I11). */
  void_reason: string | null;
  warehouse_id: string;
  to_warehouse_id: string | null;
  supplier_id: string | null;
  department_id: string | null;
  warehouse: string;
  to_warehouse: string | null;
  supplier: string | null;
  department: string | null;
  created_by_name: string | null;
  expense: {
    number: string;
    amount: number;
    status: ExpenseStatus;
    category_id: string;
    department_id: string;
    account_id: string | null;
    payment_method_id: string | null;
  } | null;
  lines: DocumentLine[];
};

/** One line of the stock card of an item. */
export type HistoryEntry = {
  id: number;
  date: string;
  quantity: number;
  value: number;
  warehouse: string;
  number: string;
  type: StockDocumentType;
  reason: string | null;
  /** Department, supplier or nothing. */
  party: string | null;
  expiry_date: string | null;
};

export type ReportRow = {
  item_id: string;
  opening_quantity: number;
  opening_value: number;
  in_quantity: number;
  in_value: number;
  out_quantity: number;
  out_value: number;
  closing_quantity: number;
  closing_value: number;
};

export type UsageRow = {
  reason: string;
  department: string | null;
  value: number;
};

export const DOCUMENT_LABELS: Record<
  StockDocumentType,
  { title: string; short: string; create: string }
> = {
  receipt: { title: "Phiếu nhập", short: "Nhập", create: "Nhập kho" },
  issue: { title: "Phiếu xuất", short: "Xuất", create: "Xuất kho" },
  transfer: {
    title: "Phiếu chuyển kho",
    short: "Chuyển",
    create: "Chuyển kho",
  },
  count: { title: "Phiếu kiểm kê", short: "Kiểm kê", create: "Kiểm kê" },
};

export const DOCUMENT_TYPES = Object.keys(
  DOCUMENT_LABELS,
) as StockDocumentType[];

export const RECEIPT_REASONS = {
  purchase: "Mua hàng",
  opening: "Tồn đầu kỳ",
  return: "Bộ phận trả lại",
  other: "Khác",
} as const;

export const ISSUE_REASONS = {
  use: "Sử dụng",
  damaged: "Hư hỏng",
  expired: "Hết hạn",
  lost: "Thất thoát",
  supplier_return: "Trả nhà cung cấp",
  other: "Khác",
} as const;

/** Goods that left with an income (FR-I15): only the income writes and changes it. */
export const SALE_REASON = "sale";

/** Words for the reason of a document; "" for a transfer or a count. */
export function reasonLabel(type: StockDocumentType, reason: string | null) {
  const labels: Record<string, string> =
    type === "receipt"
      ? RECEIPT_REASONS
      : { ...ISSUE_REASONS, [SALE_REASON]: "Bán hàng" };
  return (reason && labels[reason]) || "";
}

export const DOCUMENT_STATUS: Record<"posted" | "void", Labelled> = {
  posted: { label: "Đã ghi sổ", tone: "good" },
  void: { label: "Đã xóa", tone: "neutral" },
};
