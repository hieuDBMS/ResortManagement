// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import writeXlsxFile from "write-excel-file/node";

import type { FinanceBook } from "@/lib/finance/books";
import {
  addDays,
  comparisonOf,
  parseRange,
  type ReportRange,
} from "@/lib/finance/range";
import { inRange } from "@/lib/finance/report";
import type { FinanceReport } from "@/lib/finance/report-data";
import { revenueTarget, type RevenueTarget } from "@/lib/finance/target";
import type {
  ExpenseRow,
  FinanceEntry,
  SoldItems,
  SoldTotal,
} from "@/lib/finance/types";
import { reportSheets } from "@/lib/finance/workbook";
import type { ReportSheet } from "@/lib/finance/workbook-cells";
import { chartFeature } from "@/lib/finance/workbook-chart";
import { linksFeature } from "@/lib/finance/workbook-links";
import { sheetXmlFeature } from "@/lib/finance/workbook-sheet-xml";

const { getEntries } = vi.hoisted(() => ({ getEntries: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/finance/data", () => ({ getEntries }));

const TODAY = "2026-12-19";

const entry = (
  id: string,
  kind: "income" | "expense",
  entry_date: string,
  amount: number,
  more: Partial<FinanceEntry> = {},
): FinanceEntry => ({
  id,
  kind,
  number: `P-${id}`,
  entry_date,
  amount,
  category: kind === "income" ? "Tiền phòng" : "Thực phẩm",
  department: kind === "income" ? null : "Nhà hàng",
  payment_method: "Tiền mặt",
  account_id: "a",
  account: "Két chính",
  description: "Mô tả",
  ...more,
});

const ALL = [
  entry("1", "income", "2026-10-05", 5_000_000),
  entry("2", "income", "2026-11-10", 8_000_000),
  entry("3", "expense", "2026-12-05", 1_250_000, { description: "=1+1" }),
  entry("4", "income", "2026-12-06", 3_000_000),
];

const expense = (id: string, more: Partial<ExpenseRow>): ExpenseRow => ({
  id,
  number: `P-${id}`,
  expense_date: "2026-12-05",
  amount: 1_250_000,
  description: "Đi chợ",
  supplier_name: "Chợ Dương Đông",
  items: [],
  status: "paid",
  category_id: "c",
  department_id: "d",
  account_id: "a",
  payment_method_id: null,
  void_reason: null,
  category: "Thực phẩm",
  department: "Nhà hàng",
  account: "Két chính",
  created_by_name: "Lan",
  ...more,
});

const EXPENSES = [
  // Bought in the quarter before, for 20.000 ₫ a kilo less.
  expense("0", {
    expense_date: "2026-09-05",
    amount: 1_000_000,
    items: [{ name: "Tôm", quantity: 2, unit: "kg", unit_price: 500_000 }],
  }),
  expense("3", {
    items: [
      { name: "Tôm", quantity: 2.5, unit: "kg", unit_price: 520_000 },
      { name: "Giảm giá", quantity: 1, unit: "", unit_price: -50_000 },
    ],
  }),
  expense("9", { status: "draft", amount: 700_000 }),
  expense("8", { status: "void", amount: 1 }),
];

/** Income "4": 3.000.000 of room and food, with 100.000 off (FR-F25). */
const SOLD: SoldItems = {
  "4": [
    { name: "Phòng đôi", quantity: 2, unit: "đêm", unit_price: 1_400_000 },
    { name: "Trứng", quantity: 0.5, unit: "chục", unit_price: 600_000 },
    { name: "Giảm giá", quantity: 1, unit: "", unit_price: -100_000 },
  ],
};
const soldTotal = (
  name: string,
  unit: string,
  quantity: number,
  amount: number,
): SoldTotal => ({
  source: "Tiền phòng",
  name,
  unit,
  quantity,
  amount,
  times: 1,
});

async function sheetsOf(
  params: Record<string, string>,
  entries = ALL,
  book: FinanceBook = "resort",
  targetOf?: (
    range: ReportRange,
    report: FinanceReport,
  ) => RevenueTarget | null,
): Promise<ReportSheet[]> {
  const { loadFinanceReport } = await import("@/lib/finance/report-data");
  getEntries.mockImplementation(
    async (_: string, from: string, to: string) => ({
      data: inRange(entries, from, to),
      error: null,
    }),
  );
  const range = parseRange(params, TODAY);
  const comparison = comparisonOf(range, "previous", TODAY);
  const report = await loadFinanceReport(book, range, comparison, TODAY);
  const between = ({ from, to }: { from: string; to: string }) =>
    EXPENSES.filter((e) => e.expense_date >= from && e.expense_date <= to);
  return reportSheets({
    range,
    comparison,
    today: TODAY,
    report: report.data!,
    expenses: between(range),
    earlier: comparison && between(comparison),
    sold: SOLD,
    soldTotals: {
      now: [
        soldTotal("Phòng đôi", "đêm", 2, 2_800_000),
        soldTotal("Trứng", "chục", 0.5, 300_000),
        soldTotal("Giảm giá", "", 1, -100_000),
      ],
      before: comparison && [],
    },
    balances: [
      {
        id: "a",
        name: "Két chính",
        kind: "cash",
        bank_name: null,
        account_no: null,
        opening_balance: 0,
        is_active: true,
        total_in: 0,
        total_out: 0,
        balance: 14_750_000,
        short: 0,
      },
    ],
    photos: { "4": [{}] },
    billUrl: (id) => `https://retreat.example/finance/bill/${id}`,
    sheet: null,
    target: targetOf?.(range, report.data!) ?? null,
  });
}

type Plain = { value?: unknown; type?: unknown } | null;
const values = (sheet: ReportSheet) =>
  sheet.data.map((row) => row.map((cell) => (cell as Plain)?.value));
const rowOf = (sheet: ReportSheet, label: string) =>
  values(sheet).find((row) => String(row[0]).trim() === label);

describe("reportSheets", () => {
  let sheets: ReportSheet[];
  const named = (name: string) => sheets.find((s) => s.sheet === name)!;

  beforeEach(async () => {
    sheets = await sheetsOf({ quarter: "2026-Q4" });
  });

  it("has a sheet for each part, and one for each month with entries", () => {
    expect(sheets.map((s) => s.sheet)).toEqual([
      "Tổng quan",
      "Theo tháng",
      "Theo ngày",
      "Phân tích thu",
      "Phân tích chi",
      "Phân tích sâu",
      "Khoản thu",
      "Món đã bán",
      "Khoản chi",
      "Món đã mua",
      "Chưa chi",
      "T10-2026",
      "T11-2026",
      "T12-2026",
    ]);
  });

  it("leaves the month sheets out of the file of one month", async () => {
    const month = await sheetsOf({ month: "2026-12" });
    expect(month.some((s) => /^T\d/.test(s.sheet))).toBe(false);
  });

  it("says whose money it is, and no department where all have the same (FR-F29)", async () => {
    const text = (from: ReportSheet[]) => JSON.stringify(from.map(values));
    expect(text(sheets)).toContain("Bộ phận");
    const fish = await sheetsOf({ quarter: "2026-Q4" }, ALL, "fish");
    expect(values(fish[0])[0][0]).toBe("Thu chi tôm, cá Quý 4/2026");
    expect(text(fish)).not.toContain("Bộ phận");
    // The columns that are left still add up.
    const spent = fish.find((s) => s.sheet === "Khoản chi")!;
    expect(rowOf(spent, "Tổng cộng")).toContain(1_250_000);
    for (const sheet of fish) {
      const widest = Math.max(...sheet.data.map((row) => row.length));
      expect(sheet.columns?.length ?? widest, sheet.sheet).toBe(widest);
    }
  });

  it("gives the same totals on every sheet", () => {
    expect(rowOf(named("Tổng quan"), "Tổng thu")?.[1]).toBe(16_000_000);
    expect(rowOf(named("Tổng quan"), "Lãi / lỗ (thu − chi)")?.[1]).toBe(
      14_750_000,
    );
    expect(rowOf(named("Theo tháng"), "Tổng thu")?.at(-1)).toBe(16_000_000);
    expect(rowOf(named("Phân tích thu"), "Tổng cộng")?.[2]).toBe(16_000_000);
    expect(rowOf(named("Khoản thu"), "Tổng cộng")?.[4]).toBe(16_000_000);
    expect(rowOf(named("Khoản chi"), "Tổng cộng")?.[4]).toBe(1_250_000);
    expect(rowOf(named("Món đã mua"), "Tổng cộng")?.[6]).toBe(1_250_000);
    // The running total ends at the difference of the period.
    expect(values(named("Theo ngày")).at(-1)?.at(-1)).toBe(14_750_000);
    const december = rowOf(named("T12-2026"), "Tổng cộng")!;
    expect(december.slice(4, 7)).toEqual([3_000_000, 1_250_000, 1_750_000]);
  });

  it("has one line for what the boss pays back to all departments of an area (FR-F30)", async () => {
    const spent = ALL.filter((e) => e.kind === "expense");
    const owed = ["Nuôi gà", "Nuôi vịt"].flatMap((department) =>
      spent.map((e) => ({
        ...e,
        id: `${e.id} ${department}`,
        department,
        account: "Sếp trả cuối tháng",
      })),
    );
    const [overview] = await sheetsOf({ quarter: "2026-Q4" }, owed, "poultry");
    const lines = values(overview).filter(
      ([name]) => name === "Trong đó sếp trả cuối tháng",
    );
    expect(lines.map((row) => row[1])).toEqual([2_500_000]);
  });

  it("keeps what the boss pays back out of the total of the funds (FR-F30)", async () => {
    const owed = ALL.map((e) =>
      e.kind === "expense" ? { ...e, account: "Sếp trả cuối tháng" } : e,
    );
    const text = (sheet: ReportSheet) => values(sheet).flat().join("|");
    expect(text(named("Tổng quan"))).not.toContain("sếp trả");
    expect(rowOf(named("Tổng quan"), "Tổng các quỹ")?.[3]).toBe(1_250_000);
    const [overview] = await sheetsOf({ quarter: "2026-Q4" }, owed);
    expect(rowOf(overview, "Tổng các quỹ")?.[3]).toBe(0);
    expect(text(overview)).toContain("các bộ phận đã chi, sếp trả cuối tháng");
    const department = owed.find((e) => e.kind === "expense")!.department!;
    const rows = values(overview).filter((row) => row[0] === department);
    // The resort has one result (FR-D15): this is only what no fund paid.
    expect(rows.map((row) => row[3])).toEqual([1_250_000]);
    // It is an expense all the same.
    expect(rowOf(overview, "Tổng chi")?.[1]).toBe(1_250_000);
  });

  it("works out costs and prices, as the screen does (FR-D10)", () => {
    const deeper = named("Phân tích sâu");
    // 1.250.000 of 16.000.000, with nothing to compare in the quarter before.
    expect(rowOf(deeper, "Chi vận hành")?.slice(1, 4)).toEqual([
      0.078125,
      "–",
      "",
    ]);
    // 2,5 kg at 520.000 instead of 500.000: 50.000 more.
    expect(rowOf(deeper, "Tôm")?.slice(1, 9)).toEqual([
      2.5,
      1_300_000,
      520_000,
      "kg",
      1,
      500_000,
      50_000,
      0.04,
    ]);
    expect(rowOf(deeper, "Tổng cộng các món")?.[2]).toBe(1_300_000);
  });

  it("lists every item sold with its price (FR-F25)", () => {
    const rows = values(named("Món đã bán"));
    expect(rows[3]).toEqual([
      "Ngày",
      "Số phiếu",
      "Tên món",
      "Số lượng",
      "Đơn vị",
      "Đơn giá",
      "Thành tiền",
      "Nguồn thu",
      "Phương thức",
      "Nội dung phiếu",
    ]);
    expect(rows[4].slice(1)).toEqual([
      "P-4",
      "Phòng đôi",
      2,
      "đêm",
      1_400_000,
      2_800_000,
      "Tiền phòng",
      "Tiền mặt",
      "Mô tả",
    ]);
    expect(rowOf(named("Món đã bán"), "Tổng cộng")?.[6]).toBe(3_000_000);
    // Two items; a discount is none.
    const incomes = values(named("Khoản thu"));
    expect(incomes[3].at(-2)).toBe("Số món");
    expect(incomes.slice(4).map((row) => row.at(-2))).toEqual([0, 0, 2]);
  });

  it("sets what is left against the pay, on a sheet of its own too (FR-D17)", async () => {
    sheets = await sheetsOf(
      { month: "2026-12" },
      ALL,
      "resort",
      (range, report) =>
        revenueTarget({
          range,
          today: TODAY,
          report,
          pay: [
            {
              month: "2026-12",
              amount: 2_000_000,
              state: "expected",
              people: [
                { id: "1", name: "Lan", amount: 2_000_000, detail: ["a", "b"] },
                { id: "2", name: "Minh", amount: null, detail: ["Chưa có"] },
              ],
              unmarked: 0,
            },
          ],
        }),
    );
    expect(sheets.slice(0, 3).map(({ sheet }) => sheet)).toEqual([
      "Tổng quan",
      "Mục tiêu doanh thu",
      "Theo tháng",
    ]);
    for (const sheet of sheets.slice(0, 2)) {
      // 3.000.000 came in and 1.250.000 was spent.
      expect(rowOf(sheet, "Còn lại (thu − chi)")?.[1]).toBe(1_750_000);
      expect(rowOf(sheet, "Lương phải trả")?.[1]).toBe(2_000_000);
      expect(rowOf(sheet, "Vượt / thiếu")?.[1]).toBe(-250_000);
      expect(rowOf(sheet, "Đạt")?.[1]).toBe(0.875);
    }
    const own = sheets[1];
    expect(rowOf(own, "Lan")?.slice(0, 3)).toEqual(["Lan", 2_000_000, "a · b"]);
    expect(rowOf(own, "Minh")?.[1]).toBe("Chưa tính");
    expect(rowOf(own, "Cộng 2 người")?.[1]).toBe(2_000_000);
    expect(rowOf(own, "Chủ Nhật, 06/12/2026")?.slice(1)).toEqual([
      3_000_000, 0, 1_750_000, 2_000_000, -250_000, 0.875,
    ]);
    const file = await writeXlsxFile(sheets, {
      features: [chartFeature, linksFeature, sheetXmlFeature],
    }).toBuffer();
    expect(file.subarray(0, 2).toString()).toBe("PK");
  });

  it("links an income to the pictures of its bill (FR-F26)", () => {
    const sheet = named("Khoản thu");
    expect(values(sheet)[3].at(-1)).toBe("Hóa đơn");
    expect(values(sheet)[6].at(-1)).toBe("Xem hóa đơn");
    expect(sheet.links).toEqual([
      { cell: "I7", url: "https://retreat.example/finance/bill/4" },
    ]);
    // The library would not know this property.
    expect(sheet.data[6].at(-1)).not.toHaveProperty("href");
    expect(named("Khoản chi").links).toBeUndefined();
  });

  it("adds the items sold up by source (FR-F25)", () => {
    const deeper = named("Phân tích sâu");
    expect(rowOf(deeper, "Món đã bán: Tiền phòng")?.slice(1, 6)).toEqual([
      "Số lượng",
      "Thành tiền",
      "Đơn giá trung bình",
      "Đơn vị",
      "Số lần bán",
    ]);
    expect(rowOf(deeper, "Trứng")?.slice(1, 6)).toEqual([
      0.5,
      300_000,
      600_000,
      "chục",
      1,
    ]);
    expect(rowOf(deeper, "Giảm giá")?.slice(2, 3)).toEqual([-100_000]);
    expect(rowOf(deeper, "Tổng cộng")?.[2]).toBe(3_000_000);
    expect(values(deeper).flat()).toContainEqual(
      expect.stringMatching(/trong 16\.000\.000\s₫ thu từ Tiền phòng/),
    );
  });

  it("averages weekdays without income that comes now and then (FR-F24)", async () => {
    const deeper = (
      await sheetsOf({ quarter: "2026-Q4" }, [
        // Every one of the 11 Mondays so far, and one harvest on a Tuesday.
        ...Array.from({ length: 11 }, (_, i) =>
          entry(`w${i}`, "income", addDays("2026-10-05", i * 7), 5_000_000),
        ),
        entry("r", "income", "2026-10-06", 45_000_000, { category: "Bán lúa" }),
      ])
    ).find(({ sheet }) => sheet === "Phân tích sâu")!;
    expect(rowOf(deeper, "T2")?.slice(1, 4)).toEqual([
      11, 55_000_000, 5_000_000,
    ]);
    expect(rowOf(deeper, "T3")?.slice(1, 4)).toEqual([11, 0, 0]);
    expect(values(deeper).flat()).toContain(
      "Không tính Bán lúa: chỉ có tiền theo đợt.",
    );
  });

  it("compares suppliers when the days before were read too", () => {
    const row = rowOf(named("Phân tích chi"), "Chợ Dương Đông")!;
    expect(row.slice(2, 3)).toEqual([1_250_000]);
    expect(row[7]).toBe("Mới");
  });

  it("lists every day up to today, with a total per month", () => {
    const labels = values(named("Theo ngày")).map((row) => row[0]);
    expect(labels.filter((v) => v instanceof Date)).toHaveLength(31 + 30 + 19);
    expect(labels).toContain("Cộng tháng 10/2026");
  });

  it("writes amounts as numbers and dates as dates", () => {
    const row = named("Khoản chi").data[4] as Plain[];
    expect(row[0]).toMatchObject({
      type: Date,
      value: new Date("2026-12-05T00:00:00Z"),
    });
    expect(row[4]).toMatchObject({ type: Number, value: 1_250_000 });
    expect(row[6]).toMatchObject({ value: "Chợ Dương Đông" });
  });

  it("keeps a description that looks like a formula as text", () => {
    expect(named("Khoản chi").data[4][2]).toMatchObject({
      type: String,
      value: "=1+1",
    });
  });

  it("drops characters that would damage the file", async () => {
    const [bad] = (
      await sheetsOf({ month: "2026-12" }, [
        entry("5", "income", "2026-12-01", 1, {
          description: `a${String.fromCharCode(11)}b`,
        }),
      ])
    ).filter((s) => s.sheet === "Khoản thu");
    expect(values(bad)[4][2]).toBe("ab");
  });

  it("lists unpaid expenses apart, without the cancelled ones", () => {
    const rows = values(named("Chưa chi"));
    expect(rows).toHaveLength(5);
    expect(rows[4][1]).toBe("P-9");
  });

  it("draws the chart over the rows it points to", () => {
    const { chart, data } = named("Tổng quan");
    const first = data[chart!.rows.from - 1] as Plain[];
    const last = data[chart!.rows.to - 1] as Plain[];
    expect(first[0]?.value).toBe(chart!.labels.values[0]);
    expect(last[0]?.value).toBe(chart!.labels.values.at(-1));
    expect(last[1]?.value).toBe(chart!.series[0].values.at(-1));
    // Nothing is written where the chart sits.
    const { row } = chart!.anchor;
    expect(data.slice(row - 1, row + 15).every((r) => r.length === 0)).toBe(
      true,
    );
  });

  it("can be written as a file, also when the period is empty", async () => {
    const empty = await sheetsOf({ month: "2030-01" }, []);
    expect(empty[0].chart).toBeUndefined();
    for (const list of [sheets, empty]) {
      const file = await writeXlsxFile(list, {
        features: [chartFeature, linksFeature, sheetXmlFeature],
      }).toBuffer();
      expect(file.subarray(0, 2).toString()).toBe("PK");
    }
  });
});
