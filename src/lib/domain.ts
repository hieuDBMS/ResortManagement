/**
 * Domain types shared by the manager console. They mirror the tables planned
 * in docs/database-plan.md; once the migrations exist, replace them with the
 * generated types from src/types/database.ts.
 */

export type UserRole = "guest" | "receptionist" | "housekeeping" | "manager";

export type RoomStatus = "available" | "occupied" | "cleaning" | "maintenance";

export type BookingStatus =
  | "pending"
  | "confirmed"
  | "checked_in"
  | "checked_out"
  | "cancelled"
  | "no_show";

export type InvoiceStatus = "unpaid" | "partial" | "paid" | "void";

export type ExpenseStatus =
  "draft" | "pending_approval" | "approved" | "paid" | "rejected" | "void";

export type StockDocType = "receipt" | "issue" | "transfer" | "adjustment";

export type DocStatus = "draft" | "posted" | "void";

export type PaymentMethodKind =
  "cash" | "bank" | "card" | "ewallet" | "ota" | "credit";

export type MoneyAccountKind = "cash" | "bank" | "ewallet" | "clearing";

/** Visual tone of a status. Every tone is shown with a text label, never colour alone. */
export type Tone =
  "good" | "info" | "warning" | "serious" | "critical" | "neutral";

type Labelled = { label: string; tone: Tone };

export const ROLE_LABELS: Record<UserRole, string> = {
  guest: "Khách",
  receptionist: "Lễ tân",
  housekeeping: "Buồng phòng",
  manager: "Quản lý",
};

export const ROOM_STATUS: Record<RoomStatus, Labelled> = {
  available: { label: "Trống, sạch", tone: "good" },
  occupied: { label: "Có khách", tone: "info" },
  cleaning: { label: "Đang dọn", tone: "warning" },
  maintenance: { label: "Bảo trì", tone: "critical" },
};

export const BOOKING_STATUS: Record<BookingStatus, Labelled> = {
  pending: { label: "Chờ xác nhận", tone: "warning" },
  confirmed: { label: "Đã xác nhận", tone: "info" },
  checked_in: { label: "Đang ở", tone: "good" },
  checked_out: { label: "Đã trả phòng", tone: "neutral" },
  cancelled: { label: "Đã hủy", tone: "critical" },
  no_show: { label: "Không đến", tone: "serious" },
};

export const INVOICE_STATUS: Record<InvoiceStatus, Labelled> = {
  unpaid: { label: "Chưa thu", tone: "critical" },
  partial: { label: "Thu một phần", tone: "warning" },
  paid: { label: "Đã thu đủ", tone: "good" },
  void: { label: "Đã hủy", tone: "neutral" },
};

export const EXPENSE_STATUS: Record<ExpenseStatus, Labelled> = {
  draft: { label: "Nháp", tone: "neutral" },
  pending_approval: { label: "Chờ duyệt", tone: "warning" },
  approved: { label: "Đã duyệt", tone: "info" },
  paid: { label: "Đã chi", tone: "good" },
  rejected: { label: "Từ chối", tone: "critical" },
  void: { label: "Đã hủy", tone: "neutral" },
};

export type InvoiceLineKind = "room" | "service" | "discount" | "other";

export const INVOICE_LINE_KIND: Record<InvoiceLineKind, string> = {
  room: "Tiền phòng",
  service: "Dịch vụ",
  discount: "Giảm giá",
  other: "Khác",
};

/** A cancelled ("xóa") income: kept for the audit trail, excluded from totals. */
export const INCOME_STATUS: Record<"posted" | "void", Labelled> = {
  posted: { label: "Đã ghi sổ", tone: "good" },
  void: { label: "Đã hủy", tone: "neutral" },
};

export const DOC_STATUS: Record<DocStatus, Labelled> = {
  draft: { label: "Nháp", tone: "neutral" },
  posted: { label: "Đã ghi sổ", tone: "good" },
  void: { label: "Đã hủy", tone: "critical" },
};

export const STOCK_DOC_TYPE: Record<StockDocType, string> = {
  receipt: "Nhập kho",
  issue: "Xuất kho",
  transfer: "Chuyển kho",
  adjustment: "Điều chỉnh",
};

export const MONEY_ACCOUNT_KIND: Record<MoneyAccountKind, string> = {
  cash: "Tiền mặt",
  bank: "Ngân hàng",
  ewallet: "Ví điện tử",
  clearing: "Trung gian",
};

export const PAYMENT_METHOD_KIND: Record<PaymentMethodKind, string> = {
  cash: "Tiền mặt",
  bank: "Chuyển khoản",
  card: "Thẻ",
  ewallet: "Ví điện tử",
  ota: "OTA thu hộ",
  credit: "Công nợ",
};
