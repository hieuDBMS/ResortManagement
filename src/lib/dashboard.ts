import type { TodaySummary } from "@/lib/attendance/types";
import type { Labelled, UserRole } from "@/lib/domain";
import type { OwedMonth } from "@/lib/finance/boss";
import { monthPeriod } from "@/lib/finance/period";
import type { ExpenseRow } from "@/lib/finance/types";
import { formatCompactVND, formatDate, formatVND } from "@/lib/format";
import { formatStock, stockStatus, type StockRow } from "@/lib/inventory/stock";
import { ORDER_STATUS, type OrderStatus } from "@/lib/menu/types";
import { withoutPrice, type PurchaseRequest } from "@/lib/purchasing/types";

/**
 * What the overview says (FR-D11): a greeting, the shortcuts of each role, and one
 * line per part of the resort with what waits there. Pure functions, so that the
 * wording is tested without a database.
 */

/** By the hour at the resort, 0 to 23. */
export function greetingAt(hour: number): string {
  if (hour >= 4 && hour < 11) return "Chào buổi sáng";
  if (hour >= 11 && hour < 13) return "Chào buổi trưa";
  if (hour >= 13 && hour < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

/** "Nguyễn Minh Hiếu" → "Hiếu": people are called by their given name, the last word. */
export const givenName = (name: string): string =>
  name.trim().split(/\s+/).at(-1) ?? "";

export type ShortcutId =
  | "income"
  | "expense"
  | "receipt"
  | "attendance"
  | "days"
  | "analysis"
  | "requests"
  | "payroll"
  | "orders"
  | "request"
  | "menu"
  | "exchange"
  | "stock"
  | "documents"
  | "items";

export const SHORTCUTS: Record<ShortcutId, { label: string; href: string }> = {
  income: { label: "Ghi thu", href: "/finance/incomes?new=1" },
  expense: { label: "Ghi chi", href: "/finance/expenses?new=1" },
  receipt: { label: "Nhập kho", href: "/inventory/documents?new=receipt" },
  attendance: { label: "Chấm công", href: "/attendance" },
  days: { label: "Theo ngày", href: "/finance/reports?view=ngay" },
  analysis: { label: "Phân tích", href: "/finance/reports?view=phan-tich" },
  requests: { label: "Đề xuất", href: "/purchasing" },
  payroll: { label: "Bảng lương", href: "/attendance/payroll" },
  orders: { label: "Đơn món", href: "/orders" },
  request: { label: "Đề xuất", href: "/purchasing?new=1" },
  menu: { label: "Thực đơn", href: "/menu" },
  exchange: { label: "Đổi tiền", href: "/finance/exchange" },
  stock: { label: "Tồn kho", href: "/inventory/stock" },
  documents: { label: "Phiếu kho", href: "/inventory/documents" },
  items: { label: "Mặt hàng", href: "/inventory/items" },
};

/** Always four, so the row has one size: what each role does or reads most. */
const SHORTCUTS_OF: Record<UserRole, ShortcutId[]> = {
  manager: ["income", "expense", "receipt", "attendance"],
  director: ["days", "analysis", "requests", "payroll"],
  receptionist: ["orders", "request", "menu", "exchange"],
  housekeeping: ["request", "stock", "documents", "items"],
  guest: [],
};

export const shortcutsOf = (role: UserRole): ShortcutId[] => SHORTCUTS_OF[role];

/** One thing behind a line, shown when the line is opened. */
export type AttentionItem = {
  id: string;
  label: string;
  note: string;
  value?: string;
  status?: Labelled;
  href: string;
};

/** One part of the resort in "Cần xử lý". */
export type Attention = {
  /** True when something waits for somebody. */
  waits: boolean;
  title: string;
  detail: string;
  value?: string;
  href: string;
  /** Name of the screen behind `href`. */
  screen: string;
  items: AttentionItem[];
};

const SHOWN = 6;

/** "Khăn tắm và 3 đề xuất khác" */
const firstOf = (names: string[], noun: string): string =>
  names.length > 1
    ? `${names[0]} và ${names.length - 1} ${noun} khác`
    : (names[0] ?? "");

/** Purchase requests that wait for a decision, the oldest first (FR-P04). */
export function requestsAttention(rows: PurchaseRequest[]): Attention {
  const screen = "Đề xuất mua hàng";
  if (rows.length === 0) {
    return {
      waits: false,
      title: screen,
      detail: "Không có đề xuất nào chờ duyệt.",
      href: "/purchasing",
      screen,
      items: [],
    };
  }
  const unpriced = rows.some((row) => withoutPrice(row.items) > 0);
  const total = rows.reduce((sum, row) => sum + row.total_amount, 0);
  return {
    waits: true,
    title: `${rows.length} đề xuất chờ duyệt`,
    detail: firstOf(
      rows.map((row) => row.title),
      "đề xuất",
    ),
    // An unknown price is not zero (FR-P01).
    value:
      total > 0
        ? `${unpriced ? "từ " : ""}${formatCompactVND(total)}`
        : undefined,
    href: rows.length === 1 ? `/purchasing/${rows[0].id}` : "/purchasing",
    screen,
    items: rows.slice(0, SHOWN).map((row) => ({
      id: row.id,
      label: row.title,
      note: [
        `${row.items.length} món`,
        row.created_by_name,
        withoutPrice(row.items) > 0
          ? `${withoutPrice(row.items)} món chưa có giá`
          : null,
      ]
        .filter(Boolean)
        .join(" · "),
      value: row.total_amount > 0 ? formatVND(row.total_amount) : undefined,
      href: `/purchasing/${row.id}`,
    })),
  };
}

/** What the boss has to pay back to the departments without a fund (FR-F30). */
export function owedAttention(
  months: OwedMonth[],
  /** This month, "2026-12", and what of it is paid back already. */
  paid: { month: string; settled: number },
): Attention {
  const nameOf = (month: string) => monthPeriod(month).label.toLowerCase();
  const base = { href: "/finance/expenses", screen: "Khoản chi", items: [] };
  if (months.length === 0) {
    return {
      ...base,
      waits: false,
      title: paid.settled > 0 ? "Sếp đã trả đủ" : "Sếp trả cuối tháng",
      detail:
        paid.settled > 0
          ? `${formatVND(paid.settled)} của ${nameOf(paid.month)}.`
          : "Không có khoản nào chờ trả.",
    };
  }
  const total = months.reduce((sum, month) => sum + month.total, 0);
  const departments = [
    ...new Set(months.flatMap((month) => month.departments.map((d) => d.name))),
  ];
  return {
    ...base,
    waits: true,
    title: `Chờ sếp trả ${
      months.length === 1 ? nameOf(months[0].month) : `${months.length} tháng`
    }`,
    detail: departments.join(", "),
    value: formatCompactVND(total),
  };
}

/** Expenses written down but not paid yet, of every month (FR-D04). */
export function unpaidAttention(rows: ExpenseRow[]): Attention {
  const screen = "Khoản chi";
  if (rows.length === 0) {
    return {
      waits: false,
      title: "Khoản chưa chi",
      detail: "Không còn khoản nào chưa chi.",
      href: "/finance/expenses",
      screen,
      items: [],
    };
  }
  const oldestFirst = [...rows].sort((a, b) =>
    a.expense_date.localeCompare(b.expense_date),
  );
  // The list of expenses shows one month: open the one of the bill.
  const monthOf = (row: ExpenseRow) =>
    `/finance/expenses?month=${row.expense_date.slice(0, 7)}`;
  return {
    waits: true,
    title: `${rows.length} khoản chưa chi`,
    detail: `Cũ nhất ngày ${formatDate(oldestFirst[0].expense_date)}`,
    value: formatCompactVND(rows.reduce((sum, row) => sum + row.amount, 0)),
    href: monthOf(oldestFirst[0]),
    screen,
    items: oldestFirst.slice(0, SHOWN).map((row) => ({
      id: row.id,
      label: row.description,
      note: [formatDate(row.expense_date), row.supplier_name ?? row.department]
        .filter(Boolean)
        .join(" · "),
      value: formatVND(row.amount),
      href: monthOf(row),
    })),
  };
}

const TONE_ORDER = [
  "critical",
  "serious",
  "warning",
  "info",
  "neutral",
  "good",
];

/** Items to buy, and goods about to expire or expired (FR-D04, FR-I07). */
export function stockAttention(rows: StockRow[]): Attention {
  const screen = "Tồn kho";
  const href = "/inventory/stock";
  const waiting = rows
    .filter((row) => row.short || row.expiry)
    .map((row) => ({ row, status: stockStatus(row) }))
    .sort(
      (a, b) =>
        TONE_ORDER.indexOf(a.status.tone) - TONE_ORDER.indexOf(b.status.tone),
    );
  if (waiting.length === 0) {
    const value = rows.reduce((sum, row) => sum + row.value, 0);
    return {
      waits: false,
      title: "Kho",
      detail:
        rows.length === 0
          ? "Chưa có mặt hàng nào."
          : `Không thiếu, không cận hạn. Giá trị tồn ${formatCompactVND(value)}.`,
      href,
      screen,
      items: [],
    };
  }
  const counts = new Map<string, number>();
  for (const { status } of waiting) {
    // "Có hàng hết hạn" counts as "1 hết hạn".
    const label = status.label.replace("Có hàng ", "");
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return {
    waits: true,
    title: `${waiting.length} mặt hàng cần mua, cận hạn`,
    detail: sentence([...counts].map(([label, n]) => `${n} ${label}`)),
    href,
    screen,
    items: waiting.slice(0, SHOWN).map(({ row, status }) => ({
      id: row.item.id,
      label: row.item.name,
      note: `Còn ${formatStock(row.total, row.item.base_unit)}${
        row.item.min_stock > 0
          ? ` / tối thiểu ${formatStock(row.item.min_stock)}`
          : ""
      }`,
      status,
      href,
    })),
  };
}

const sentence = (parts: string[]) =>
  parts.map((part) => part.toLocaleLowerCase("vi")).join(", ");

/** Who is at work today and who is not marked yet, for managers (FR-H10). */
export function attendanceAttention(summary: TodaySummary): Attention {
  const base = { href: "/attendance", screen: "Chấm công", items: [] };
  const { employed, marked, expected, counts } = summary;
  if (employed === 0) {
    return {
      ...base,
      waits: false,
      title: "Chấm công",
      detail: "Chưa có hồ sơ nhân viên nào.",
    };
  }
  const working = counts.work ?? 0;
  const detail =
    marked === 0
      ? `Chưa chấm ai trong ${employed} người.`
      : `${working} đi làm, ${marked - working} nghỉ hoặc vắng, trong ${employed} người.`;
  return expected > 0
    ? {
        ...base,
        waits: true,
        title: `${expected} người chưa chấm công`,
        detail,
      }
    : { ...base, waits: false, title: "Đã chấm công hôm nay", detail };
}

export type OrdersToday = Partial<Record<OrderStatus, number>>;

/** Dishes ordered with the QR menu today. Never an amount: an order is not income (FR-M04). */
export function ordersAttention(orders: OrdersToday): Attention {
  const base = { href: "/orders", screen: "Đơn gọi món", items: [] };
  const count = (status: OrderStatus) => orders[status] ?? 0;
  const waiting = count("new") + count("printed");
  const total = waiting + count("done") + count("cancelled");
  if (total === 0) {
    return {
      ...base,
      waits: false,
      title: "Đơn gọi món",
      detail: "Hôm nay chưa có đơn nào.",
    };
  }
  const detail = `Hôm nay ${total} đơn: ${sentence(
    (["new", "printed", "done", "cancelled"] as const)
      .filter((status) => count(status) > 0)
      .map((status) => `${count(status)} ${ORDER_STATUS[status].label}`),
  )}.`;
  return waiting > 0
    ? { ...base, waits: true, title: `${waiting} đơn gọi món đang chờ`, detail }
    : { ...base, waits: false, title: "Đã phục vụ hết đơn gọi món", detail };
}
