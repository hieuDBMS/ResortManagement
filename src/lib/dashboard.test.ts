import { describe, expect, it } from "vitest";

import type { TodaySummary } from "@/lib/attendance/types";
import {
  attendanceAttention,
  givenName,
  greetingAt,
  ordersAttention,
  owedAttention,
  requestsAttention,
  shortcutsOf,
  SHORTCUTS,
  stockAttention,
  unpaidAttention,
} from "@/lib/dashboard";
import type { UserRole } from "@/lib/domain";
import { owedByMonth } from "@/lib/finance/boss";
import type { ExpenseRow } from "@/lib/finance/types";
import { stockRows, type StockRow } from "@/lib/inventory/stock";
import type { PurchaseRequest } from "@/lib/purchasing/types";

describe("greeting", () => {
  it("follows the hour at the resort", () => {
    expect([0, 3, 4, 10, 11, 12, 13, 17, 18, 23].map(greetingAt)).toEqual([
      "Chào buổi tối",
      "Chào buổi tối",
      "Chào buổi sáng",
      "Chào buổi sáng",
      "Chào buổi trưa",
      "Chào buổi trưa",
      "Chào buổi chiều",
      "Chào buổi chiều",
      "Chào buổi tối",
      "Chào buổi tối",
    ]);
  });

  it("calls people by their given name", () => {
    expect(givenName("Nguyễn Minh Hiếu")).toBe("Hiếu");
    expect(givenName("  dunghoa ")).toBe("dunghoa");
    expect(givenName("")).toBe("");
  });
});

describe("shortcutsOf", () => {
  it("gives everybody four, so the row has one size", () => {
    const roles: UserRole[] = [
      "manager",
      "director",
      "receptionist",
      "housekeeping",
    ];
    for (const role of roles) expect(shortcutsOf(role)).toHaveLength(4);
  });

  it("offers a new record only to who may write it", () => {
    const opensForm = (role: UserRole) =>
      shortcutsOf(role).filter((id) => SHORTCUTS[id].href.includes("new="));
    expect(opensForm("manager")).toEqual(["income", "expense", "receipt"]);
    // A director reads and decides, and writes nothing (FR-A09).
    expect(opensForm("director")).toEqual([]);
    expect(opensForm("receptionist")).toEqual(["request"]);
    expect(opensForm("housekeeping")).toEqual(["request"]);
  });
});

const request = (over: Partial<PurchaseRequest>): PurchaseRequest =>
  ({
    id: "r1",
    title: "Khăn tắm",
    total_amount: 2_500_000,
    created_by_name: "Hoa",
    items: [{ unit_price: 50_000 }],
    ...over,
  }) as PurchaseRequest;

describe("requestsAttention", () => {
  it("says so when nothing waits", () => {
    expect(requestsAttention([])).toMatchObject({ waits: false, items: [] });
  });

  it("opens the request itself when there is only one", () => {
    expect(requestsAttention([request({})])).toMatchObject({
      waits: true,
      title: "1 đề xuất chờ duyệt",
      detail: "Khăn tắm",
      value: "2,5 tr",
      href: "/purchasing/r1",
    });
  });

  it("does not pass an unknown price off as nothing", () => {
    const unknown = [
      request({ id: "r1" }),
      request({
        id: "r2",
        title: "Máy xay",
        total_amount: 0,
        items: [{ unit_price: null }] as PurchaseRequest["items"],
      }),
    ];
    const said = requestsAttention(unknown);
    expect(said.detail).toBe("Khăn tắm và 1 đề xuất khác");
    expect(said.value).toBe("từ 2,5 tr");
    expect(said.href).toBe("/purchasing");
    expect(said.items[1]).toMatchObject({
      note: "1 món · Hoa · 1 món chưa có giá",
      value: undefined,
    });
  });
});

const bill = (id: string, expense_date: string, amount: number): ExpenseRow =>
  ({
    id,
    expense_date,
    amount,
    description: `Khoản ${id}`,
    supplier_name: null,
    department: "Bếp",
  }) as ExpenseRow;

describe("owedAttention (FR-F30)", () => {
  const spent = (entry_date: string, department: string, amount: number) => ({
    entry_date,
    department,
    amount,
  });
  const NOTHING = { month: "2026-12", settled: 0 };

  it("says which departments spent and how much waits", () => {
    const december = [
      spent("2026-12-08", "Nuôi gà", 1_500_000),
      spent("2026-12-09", "Vườn", 11_000_000),
    ];
    expect(owedAttention(owedByMonth(december), NOTHING)).toMatchObject({
      waits: true,
      title: "Chờ sếp trả tháng 12/2026",
      detail: "Vườn, Nuôi gà",
      value: "12,5 tr",
    });
    expect(
      owedAttention(
        owedByMonth([...december, spent("2026-11-08", "Vườn", 500_000)]),
        NOTHING,
      ),
    ).toMatchObject({
      title: "Chờ sếp trả 2 tháng",
      detail: "Vườn, Nuôi gà",
      value: "13 tr",
    });
  });

  it("says what is paid back, and when there was nothing", () => {
    const paid = owedAttention([], { month: "2026-12", settled: 700_000 });
    expect(paid).toMatchObject({ waits: false, title: "Sếp đã trả đủ" });
    expect(paid.detail.replace(/\s/g, " ")).toBe(
      "700.000 ₫ của tháng 12/2026.",
    );
    expect(owedAttention([], NOTHING)).toMatchObject({
      waits: false,
      title: "Sếp trả cuối tháng",
      detail: "Không có khoản nào chờ trả.",
    });
  });
});

describe("unpaidAttention", () => {
  it("puts the oldest bill first and opens its month", () => {
    const said = unpaidAttention([
      bill("b", "2026-12-18", 5_000_000),
      bill("a", "2026-11-28", 2_650_000),
    ]);
    expect(said).toMatchObject({
      waits: true,
      title: "2 khoản chưa chi",
      detail: "Cũ nhất ngày 28/11/2026",
      value: "7,7 tr",
      href: "/finance/expenses?month=2026-11",
    });
    expect(said.items.map((item) => [item.id, item.href])).toEqual([
      ["a", "/finance/expenses?month=2026-11"],
      ["b", "/finance/expenses?month=2026-12"],
    ]);
  });

  it("is in order when everything is paid", () => {
    expect(unpaidAttention([])).toMatchObject({ waits: false, items: [] });
  });
});

const stockRow = (
  name: string,
  over: Partial<StockRow> & { min?: number },
): StockRow =>
  ({
    item: { id: name, name, base_unit: "cái", min_stock: over.min ?? 0 },
    total: 10,
    value: 100_000,
    level: "ok",
    short: false,
    expiry: null,
    ...over,
  }) as StockRow;

describe("stockAttention", () => {
  it("puts what is worst first and counts by what is wrong", () => {
    const said = stockAttention([
      stockRow("Đủ", {}),
      stockRow("Bóng đèn", { level: "low", short: true, min: 20 }),
      stockRow("Nước suối", { expiry: "soon" }),
      stockRow("Coca", { expiry: "expired" }),
      stockRow("Khăn", { level: "low", short: true, min: 60 }),
    ]);
    expect(said.title).toBe("4 mặt hàng cần mua, cận hạn");
    expect(said.detail).toBe("1 hết hạn, 1 sắp hết hạn, 2 sắp hết");
    expect(said.items.map((item) => item.label)).toEqual([
      "Coca",
      "Nước suối",
      "Bóng đèn",
      "Khăn",
    ]);
    expect(said.items[2].note).toBe("Còn 10 cái / tối thiểu 20");
  });

  it("tells the value of the stock when nothing is wrong", () => {
    expect(stockAttention([stockRow("Đủ", {})]).detail).toContain("100 k");
    expect(stockAttention(stockRows(EMPTY, "2026-12-22")).detail).toBe(
      "Chưa có mặt hàng nào.",
    );
  });
});

const EMPTY = { items: [], balances: [], lots: [] };

describe("attendanceAttention", () => {
  const summary = (over: Partial<TodaySummary>): TodaySummary => ({
    employed: 14,
    marked: 9,
    expected: 5,
    counts: { work: 7, paid_leave: 1, rest: 1 },
    ...over,
  });

  it("names who is marked, away and not marked yet (FR-H10)", () => {
    expect(attendanceAttention(summary({}))).toMatchObject({
      waits: true,
      title: "5 người chưa chấm công",
      detail: "7 đi làm, 2 nghỉ hoặc vắng, trong 14 người.",
    });
  });

  it("never reads a day without marks as an absence", () => {
    expect(
      attendanceAttention(summary({ marked: 0, expected: 14, counts: {} })),
    ).toMatchObject({ waits: true, detail: "Chưa chấm ai trong 14 người." });
  });

  it("is in order once everybody expected is marked", () => {
    expect(attendanceAttention(summary({ expected: 0 })).waits).toBe(false);
    expect(
      attendanceAttention({ employed: 0, marked: 0, expected: 0, counts: {} }),
    ).toMatchObject({ waits: false, detail: "Chưa có hồ sơ nhân viên nào." });
  });
});

describe("ordersAttention", () => {
  it("counts orders, never money (FR-M04)", () => {
    const said = ordersAttention({ new: 2, printed: 1, done: 8, cancelled: 1 });
    expect(said).toMatchObject({
      waits: true,
      title: "3 đơn gọi món đang chờ",
      detail: "Hôm nay 12 đơn: 2 mới, 1 đang làm, 8 đã phục vụ, 1 đã hủy.",
    });
    expect(said.value).toBeUndefined();
  });

  it("tells a quiet day from a day with everything served", () => {
    expect(ordersAttention({})).toMatchObject({
      waits: false,
      title: "Đơn gọi món",
    });
    expect(ordersAttention({ done: 3 })).toMatchObject({
      waits: false,
      title: "Đã phục vụ hết đơn gọi món",
    });
  });
});
