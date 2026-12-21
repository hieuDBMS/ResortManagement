/** Domain types shared by the manager console, with their Vietnamese labels. */

export type UserRole =
  "guest" | "receptionist" | "housekeeping" | "manager" | "director";

/** The form only uses draft and paid; the database still knows the others. */
export type ExpenseStatus =
  "draft" | "pending_approval" | "approved" | "paid" | "rejected" | "void";

export type PaymentMethodKind =
  "cash" | "bank" | "card" | "ewallet" | "ota" | "credit";

export type MoneyAccountKind = "cash" | "bank" | "ewallet" | "clearing";

/** Visual tone of a status. Every tone is shown with a text label, never colour alone. */
export type Tone =
  "good" | "info" | "warning" | "serious" | "critical" | "neutral";

export type Labelled = { label: string; tone: Tone };

export const ROLE_LABELS: Record<UserRole, string> = {
  guest: "Khách",
  receptionist: "Lễ tân",
  housekeeping: "Buồng phòng",
  manager: "Quản lý",
  director: "Giám đốc",
};

export const EXPENSE_STATUS: Record<ExpenseStatus, Labelled> = {
  draft: { label: "Chưa chi", tone: "warning" },
  pending_approval: { label: "Chờ duyệt", tone: "warning" },
  approved: { label: "Đã duyệt", tone: "info" },
  paid: { label: "Đã chi", tone: "good" },
  rejected: { label: "Từ chối", tone: "critical" },
  void: { label: "Đã hủy", tone: "neutral" },
};

/** Kind of a line read from a receipt (FR-F08). */
export type ReceiptLineKind = "room" | "service" | "discount" | "other";

/** A cancelled ("xóa") income: kept for the audit trail, excluded from totals. */
export const INCOME_STATUS: Record<"posted" | "void", Labelled> = {
  posted: { label: "Đã ghi sổ", tone: "good" },
  void: { label: "Đã hủy", tone: "neutral" },
};

export const MONEY_ACCOUNT_KIND: Record<MoneyAccountKind, string> = {
  cash: "Tiền mặt",
  bank: "Ngân hàng",
  ewallet: "Ví điện tử",
  clearing: "Trung gian",
};
