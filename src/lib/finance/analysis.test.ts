import { describe, expect, it } from "vitest";

import {
  costRatios,
  driverOf,
  hasBase,
  itemTotals,
  leftOutNote,
  moneyFlow,
  occasionalSources,
  priceChanges,
  soldBySource,
  type ItemTotal,
} from "@/lib/finance/analysis";
import { addDays } from "@/lib/finance/range";
import type { BreakdownRow } from "@/lib/finance/report";
import type { ExpenseRow, FinanceEntry, SoldTotal } from "@/lib/finance/types";

const row = (
  label: string,
  value: number,
  previous: number | null = null,
): BreakdownRow => ({
  label,
  value,
  share: 0,
  change: previous === null ? null : { current: value, previous },
  count: 1,
  top: [],
});

describe("moneyFlow", () => {
  const rooms = (value: number) => [{ label: "Tiền phòng", value }];

  it("adds up every source first, then takes the expenses off (FR-F24)", () => {
    const steps = moneyFlow(
      [
        { label: "Tiền phòng", value: 60 },
        { label: "Bán tôm", value: 30 },
        { label: "Khác", value: 10 },
        { label: "Bán lúa", value: 0 },
      ],
      [{ label: "Khác", value: 45 }],
    );
    expect(steps).toEqual([
      { label: "Tiền phòng", amount: 60, from: 0, to: 60, kind: "source" },
      { label: "Bán tôm", amount: 30, from: 60, to: 90, kind: "source" },
      { label: "Khác", amount: 10, from: 90, to: 100, kind: "source" },
      { label: "Tổng thu", amount: 100, from: 0, to: 100, kind: "income" },
      { label: "Khác", amount: 45, from: 55, to: 100, kind: "expense" },
      { label: "Còn lại", amount: 55, from: 0, to: 55, kind: "left" },
    ]);
  });

  it("puts small sources together without losing any money", () => {
    const steps = moneyFlow(
      Array.from({ length: 9 }, (_, i) => ({ label: `N${i}`, value: 10 })),
      [],
    );
    expect(steps.map(({ label }) => label)).toEqual([
      "N0",
      "N1",
      "N2",
      "N3",
      "N4",
      "N5",
      "3 nguồn khác",
      "Tổng thu",
      "Còn lại",
    ]);
    expect(steps[7]).toMatchObject({ amount: 90, from: 0, to: 90 });
  });

  it("takes one category after another off the income", () => {
    const steps = moneyFlow(rooms(100), [
      { label: "Lương", value: 40 },
      { label: "Thực phẩm", value: 25 },
      { label: "Không chi", value: 0 },
    ]);
    expect(steps).toEqual([
      { label: "Tổng thu", amount: 100, from: 0, to: 100, kind: "income" },
      { label: "Lương", amount: 40, from: 60, to: 100, kind: "expense" },
      { label: "Thực phẩm", amount: 25, from: 35, to: 60, kind: "expense" },
      { label: "Còn lại", amount: 35, from: 0, to: 35, kind: "left" },
    ]);
  });

  it("goes below zero when more was spent than came in", () => {
    const steps = moneyFlow(rooms(10), [{ label: "Lương", value: 30 }]);
    expect(steps[1]).toMatchObject({ from: -20, to: 10 });
    expect(steps[2]).toEqual({
      label: "Chi vượt thu",
      amount: -20,
      from: -20,
      to: 0,
      kind: "left",
    });
  });

  it("puts small categories together, but never a single one", () => {
    const many = (count: number) =>
      Array.from({ length: count }, (_, i) => ({ label: `C${i}`, value: 1 }));
    expect(moneyFlow(rooms(100), many(8)).map((s) => s.label)).toContain("C7");
    const steps = moneyFlow(rooms(100), many(10));
    expect(steps).toHaveLength(10);
    expect(steps[8]).toMatchObject({ label: "3 hạng mục khác", amount: 3 });
    expect(steps[9].amount).toBe(90);
  });
});

describe("occasionalSources (FR-F24)", () => {
  const TODAY = "2026-12-23";
  const sold = (category: string, daysAgo: number[]) =>
    daysAgo.map((days) => ({
      kind: "income" as const,
      category,
      entry_date: addDays(TODAY, -days),
    }));
  const every = (step: number, count: number) =>
    Array.from({ length: count }, (_, i) => i * step);

  it("tells a harvest from what brings in money every week", () => {
    const found = occasionalSources(
      [
        ...sold("Nhà hàng", every(1, 90)),
        // Only at weekends, but every weekend.
        ...sold("Tiền phòng", every(7, 13)),
        // Five days of one harvest, six weeks ago, and two harvests of rice.
        ...sold("Bán tôm", [39, 40, 41, 42, 43]),
        ...sold("Bán lúa", [20, 140]),
      ],
      TODAY,
    );
    expect([...found].sort()).toEqual(["Bán lúa", "Bán tôm"]);
  });

  it("takes a first sale for one of a kind, not for daily business", () => {
    const found = occasionalSources(
      [
        ...sold("Tiền phòng", every(1, 90)),
        ...sold("Bán tôm", [0]),
        // Opened two weeks ago.
        ...sold("Quầy bar", every(1, 14)),
      ],
      TODAY,
    );
    expect([...found]).toEqual(["Bán tôm"]);
  });

  it("misses nothing in books that have only just begun", () => {
    const week = [
      ...sold("Tiền phòng", [1, 2, 5]),
      ...sold("Nhà hàng", every(1, 6)),
      ...sold("Bán tôm", [3]),
    ];
    expect(occasionalSources(week, TODAY).size).toBe(0);
    // One income with a date of long ago does not make the weeks between count.
    expect(
      occasionalSources([...week, ...sold("Tiền phòng", [340])], TODAY).size,
    ).toBe(0);
  });

  it("looks at income up to the day only", () => {
    expect(
      occasionalSources(
        [
          ...sold("Bán tôm", [-3]),
          { kind: "expense", category: "Khác", entry_date: TODAY },
        ],
        TODAY,
      ).size,
    ).toBe(0);
  });

  it("names what a figure leaves out", () => {
    expect(leftOutNote([])).toBe("");
    expect(leftOutNote(["Bán lúa", "Bán tôm"])).toBe(
      "Không tính Bán lúa, Bán tôm: chỉ có tiền theo đợt.",
    );
    expect(leftOutNote(["a", "b", "c", "d"])).toContain("4 nguồn");
  });
});

describe("driverOf", () => {
  it("names the part that moved the total most, in its direction", () => {
    expect(
      driverOf([
        row("Phòng", 50_000_000, 60_000_000),
        row("Nhà hàng", 90_000_000, 55_000_000),
        row("Quầy bar", 12_000_000, 2_000_000),
      ]),
    ).toEqual({ label: "Nhà hàng", diff: 35_000_000 });
  });

  it("says nothing without a comparison or about small change", () => {
    expect(driverOf([row("Phòng", 5_000_000)])).toBeNull();
    expect(driverOf([row("Phòng", 5_500_000, 5_000_000)])).toBeNull();
  });
});

describe("costRatios", () => {
  it("sets costs against the income they belong to, on both sides", () => {
    const ratios = costRatios(
      [row("Phòng", 600, 500), row("Nhà hàng", 300, 200)],
      [
        row("Thực phẩm", 90, 80),
        row("Lương & bảo hiểm", 180, 210),
        row("Đầu tư tài sản", 400, 0),
      ],
    );
    expect(ratios.map((r) => [r.name, r.current, r.previous])).toEqual([
      ["Giá vốn ăn uống", 0.3, 0.4],
      ["Lương & bảo hiểm", 0.2, 0.3],
      // Buying assets is no running cost.
      ["Chi vận hành", 0.3, 290 / 700],
    ]);
  });

  it("has no earlier value without earlier income", () => {
    const [ratio] = costRatios(
      [row("Phòng", 600, 0)],
      [row("Lương & bảo hiểm", 180, 100)],
    );
    expect(ratio).toMatchObject({ current: 0.3, previous: null });
    expect(costRatios([], [row("Lương & bảo hiểm", 180)])).toEqual([]);
  });
});

const expense = (
  items: ExpenseRow["items"],
  status: ExpenseRow["status"] = "paid",
) => ({ status, items }) as ExpenseRow;

describe("itemTotals", () => {
  it("adds up an item over every paid expense, whatever its capitals", () => {
    const totals = itemTotals([
      expense([
        { name: "Thịt bò", quantity: 2, unit: "kg", unit_price: 250_000 },
        { name: "Giảm giá", quantity: 1, unit: "", unit_price: -20_000 },
      ]),
      expense([
        { name: "thịt bò ", quantity: 1.5, unit: "Kg", unit_price: 260_000 },
        { name: "Thịt bò", quantity: 1, unit: "hộp", unit_price: 90_000 },
      ]),
      expense(
        [{ name: "Thịt bò", quantity: 9, unit: "kg", unit_price: 1 }],
        "draft",
      ),
    ]);
    expect(totals).toEqual([
      { name: "Thịt bò", unit: "kg", quantity: 3.5, amount: 890_000, count: 2 },
      { name: "Thịt bò", unit: "hộp", quantity: 1, amount: 90_000, count: 1 },
    ]);
  });
});

describe("priceChanges", () => {
  const item = (name: string, quantity: number, amount: number): ItemTotal => ({
    name,
    unit: "kg",
    quantity,
    amount,
    count: 1,
  });

  it("compares average prices, the dearest change first", () => {
    const changes = priceChanges(
      [
        item("Thịt bò", 10, 3_000_000), // 300.000 each
        item("Cá lóc", 5, 450_000), // 90.000 each
        item("Gạo", 50, 1_010_000), // hardly changed
        item("Tôm", 1, 300_000), // new
      ],
      [
        item("thịt bò", 8, 2_000_000), // 250.000 each
        item("Cá lóc", 10, 1_000_000), // 100.000 each
        item("Gạo", 50, 1_000_000),
      ],
    );
    expect(changes).toEqual([
      {
        name: "Thịt bò",
        unit: "kg",
        before: 250_000,
        now: 300_000,
        extra: 500_000,
      },
      {
        name: "Cá lóc",
        unit: "kg",
        before: 100_000,
        now: 90_000,
        extra: -50_000,
      },
    ]);
  });
});

describe("soldBySource (FR-F25)", () => {
  const sold = (
    name: string,
    quantity: number,
    amount: number,
    more: Partial<SoldTotal> = {},
  ): SoldTotal => ({
    source: "Nhà hàng",
    name,
    unit: "",
    quantity,
    amount,
    times: 1,
    ...more,
  });
  const income = (category: string, amount: number) =>
    ({ kind: "income", category, amount }) as FinanceEntry;
  const now = {
    totals: [
      sold("nước suối", 3, 45_000),
      sold("Nước suối", 7, 105_000, { times: 4 }),
      sold("Lẩu cá lăng", 2, 1_100_000, { times: 2 }),
      sold("Trà đá", 9, 0, { times: 5 }),
      sold("Giảm giá", 2, -50_000, { times: 2 }),
      sold("Tôm sú", 40, 7_200_000, { source: "Bán tôm", unit: "kg" }),
    ],
    entries: [income("Nhà hàng", 1_500_000), income("Bán tôm", 7_200_000)],
  };

  it("lists the items of each source, however they were capitalised", () => {
    const [restaurant, shrimp] = soldBySource(now, null);
    expect(restaurant).toMatchObject({
      source: "Nhà hàng",
      income: 1_500_000,
      // What the bills with items add up to, discounts taken off.
      listed: 1_200_000,
      discount: { amount: 50_000, count: 2 },
    });
    expect(
      restaurant.items.map((i) => [i.name, i.quantity, i.amount, i.count]),
    ).toEqual([
      ["Lẩu cá lăng", 2, 1_100_000, 2],
      ["Nước suối", 10, 150_000, 5],
      ["Trà đá", 9, 0, 5],
    ]);
    expect(restaurant.items[0].before).toBeNull();
    // Fewer lines, though more money: it comes after the restaurant.
    expect(shrimp).toMatchObject({ source: "Bán tôm", listed: 7_200_000 });
  });

  it("compares an item when both periods write as much down", () => {
    const before = {
      totals: [sold("NƯỚC SUỐI", 5, 75_000), sold("Bia", 20, 500_000)],
      entries: [income("Nhà hàng", 700_000)],
    };
    const [{ items }] = soldBySource(now, before);
    expect(items.map((i) => i.before)).toEqual([
      { quantity: 0, amount: 0 },
      { name: "NƯỚC SUỐI", unit: "", quantity: 5, amount: 75_000, count: 1 },
      { quantity: 0, amount: 0 },
    ]);
  });

  it("says nothing of a period that hardly wrote any item down", () => {
    const before = {
      totals: [sold("Nước suối", 5, 75_000)],
      entries: [income("Nhà hàng", 9_000_000)],
    };
    const [{ items }] = soldBySource(now, before);
    expect(items.every((i) => i.before === null)).toBe(true);
  });
});

describe("hasBase", () => {
  it("needs records on the other side of the comparison", () => {
    const totals = (income: number, expense: number) => ({
      previous: { income, expense, net: income - expense },
    });
    expect(hasBase(null)).toBe(false);
    expect(hasBase(totals(0, 0))).toBe(false);
    expect(hasBase(totals(0, 5))).toBe(true);
  });
});
