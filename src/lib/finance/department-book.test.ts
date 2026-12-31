import { describe, expect, it } from "vitest";

import {
  departmentDays,
  departmentsIn,
  quietDepartments,
} from "@/lib/finance/department-book";
import { resultsByDepartment } from "@/lib/finance/result";
import type { LineItem } from "@/lib/finance/items";
import type { FinanceEntry } from "@/lib/finance/types";

let next = 0;
const entry = (more: Partial<FinanceEntry>): FinanceEntry => ({
  id: String((next += 1)),
  kind: "expense",
  number: "PC-1",
  entry_date: "2026-12-02",
  amount: 100_000,
  description: "Chi phí vườn",
  category: "Trồng trọt & chăn nuôi",
  department: "Vườn",
  payment_method: null,
  account_id: "boss",
  account: "Sếp trả cuối tháng",
  ...more,
});
const sold = (more: Partial<FinanceEntry>) =>
  entry({ kind: "income", category: "Nhà hàng", department: null, ...more });
const plain = (text: string) => text.replace(/\s/g, " ");

const DECEMBER = { from: "2026-12-01", to: "2026-12-31" };
const book = (
  entries: FinanceEntry[],
  items: Record<string, LineItem[]> = {},
) =>
  departmentsIn(
    departmentDays("resort", entries, items, DECEMBER.from),
    DECEMBER,
  );

describe("the days of a department (FR-D14, FR-D15)", () => {
  it("has them the latest first, with what was bought", () => {
    const [hens, garden] = book(
      [
        entry({ entry_date: "2026-12-02" }),
        entry({ entry_date: "2026-12-05", description: "Tiền công" }),
        entry({ entry_date: "2026-12-05", description: "Tiền điện" }),
        entry({ id: "hens", department: "Nuôi gà", amount: 200_000 }),
      ],
      {
        hens: [
          { name: "Cám viên", quantity: 2, unit: "bao", unit_price: 50_000 },
          { name: "Xăng", quantity: 1, unit: "", unit_price: 100_000 },
        ],
      },
    );
    expect([hens.name, hens.net]).toEqual(["Nuôi gà", -200_000]);
    expect(hens.days[0].what.map(plain)).toEqual([
      "Cám viên, 2 bao: 100.000 ₫",
      "Xăng: 100.000 ₫",
    ]);
    expect(garden.net).toBe(-300_000);
    expect(
      garden.days.map(({ date, expense, what }) => [
        date,
        expense,
        what.map(plain),
      ]),
    ).toEqual([
      ["2026-12-05", 200_000, ["Tiền công: 100.000 ₫", "Tiền điện: 100.000 ₫"]],
      ["2026-12-02", 100_000, ["Chi phí vườn: 100.000 ₫"]],
    ]);
  });

  it("puts the incomes of a source to its department, day by day", () => {
    const [restaurant] = book([
      sold({ amount: 500_000 }),
      sold({ amount: 250_000 }),
      entry({ department: "Nhà hàng", amount: 350_000 }),
      sold({ entry_date: "2026-12-03", amount: 100_000 }),
    ]);
    expect(restaurant).toMatchObject({
      name: "Nhà hàng",
      income: 850_000,
      expense: 350_000,
      net: 500_000,
      sources: ["Nhà hàng"],
    });
    expect(restaurant.days).toMatchObject([
      { date: "2026-12-03", income: 100_000, count: 1, expense: 0, what: [] },
      { date: "2026-12-02", income: 750_000, count: 3, expense: 350_000 },
    ]);
  });

  it("names the largest things of a day with many", () => {
    const list = Array.from({ length: 11 }, (_, i) => ({
      name: `Thứ ${i}`,
      quantity: 1,
      unit: "",
      unit_price: (i + 1) * 1000,
    }));
    const [{ days }] = book(
      [entry({ id: "a", amount: 45_000 }), entry({ id: "b", amount: 21_000 })],
      { a: list.slice(0, 9), b: list.slice(9) },
    );
    expect(days[0]).toMatchObject({ expense: 66_000, more: 5 });
    expect(days[0].what).toHaveLength(6);
    expect(plain(days[0].what[0])).toBe("Thứ 10: 11.000 ₫");
  });

  it("keeps only the amounts of older months, so that the page stays small", () => {
    const [day] = departmentDays(
      "resort",
      [entry({ entry_date: "2026-10-31", amount: 70_000 })],
      {},
      "2026-11-01",
    );
    expect(day).toMatchObject({ expense: 70_000, what: [], more: 0 });
  });
});

it("keeps an area that is not divided in one piece, whatever its entries name (FR-F29)", () => {
  const days = departmentDays(
    "garden",
    [
      entry({ entry_date: "2026-12-02" }),
      entry({ entry_date: "2026-12-02", department: "Ruộng" }),
      sold({ entry_date: "2026-12-02", category: "Bán lúa", amount: 900_000 }),
    ],
    {},
    DECEMBER.from,
  );
  expect(days).toMatchObject([
    { name: "Vườn, ruộng", income: 900_000, expense: 200_000, count: 3 },
  ]);
});

describe("departments in a period (FR-D16)", () => {
  const entries = [
    sold({ entry_date: "2026-11-30", amount: 900_000 }),
    sold({ entry_date: "2026-12-01", amount: 400_000 }),
    sold({ category: "Khác", amount: 50_000 }),
    entry({ entry_date: "2026-11-30", department: "Ao tôm" }),
    entry({ entry_date: "2026-12-31", amount: 120_000 }),
    entry({ department: "Kỹ thuật", amount: 30_000 }),
  ];
  const days = departmentDays("resort", entries, {}, "2026-11-01");

  it("adds up the first and the last day of it and no other", () => {
    expect(
      departmentsIn(days, DECEMBER).map(({ name, net, shared }) => [
        name,
        net,
        shared,
      ]),
    ).toEqual([
      ["Nhà hàng", 400_000, false],
      ["Khác", 50_000, false],
      ["Kỹ thuật", -30_000, true],
      ["Vườn", -120_000, false],
    ]);
  });

  it("says the same as the report, which adds up the entries themselves", () => {
    const ofReport = resultsByDepartment({
      book: "resort",
      entries: entries.filter(({ entry_date }) => entry_date >= DECEMBER.from),
    });
    expect(departmentsIn(days, DECEMBER)).toMatchObject(ofReport);
  });

  it("names who has nothing in it", () => {
    expect(quietDepartments(days, DECEMBER)).toEqual(["Ao tôm"]);
    expect(
      quietDepartments(days, { from: "2026-11-30", to: "2026-11-30" }),
    ).toEqual(["Khác", "Kỹ thuật", "Vườn"]);
  });
});
