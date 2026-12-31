import { describe, expect, it } from "vitest";

import {
  daysIn,
  departmentDays,
  departmentsIn,
  quietDepartments,
  sumOfDays,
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
  description: "Chi phí gà",
  category: "Thức ăn chăn nuôi",
  department: "Nuôi gà",
  payment_method: null,
  account_id: "boss",
  account: "Sếp trả cuối tháng",
  ...more,
});
const sold = (more: Partial<FinanceEntry>) =>
  entry({ kind: "income", category: "Bán vịt", department: null, ...more });
const plain = (text: string) => text.replace(/\s/g, " ");

const DECEMBER = { from: "2026-12-01", to: "2026-12-31" };
const book = (
  entries: FinanceEntry[],
  items: Record<string, LineItem[]> = {},
) =>
  departmentsIn(
    departmentDays("poultry", entries, items, DECEMBER.from),
    DECEMBER,
  );

describe("the days of a department (FR-D14, FR-D15)", () => {
  it("has them the latest first, with what was bought", () => {
    const [ducks, hens] = book(
      [
        entry({ entry_date: "2026-12-02" }),
        entry({ entry_date: "2026-12-05", description: "Tiền công" }),
        entry({ entry_date: "2026-12-05", description: "Tiền điện" }),
        entry({ id: "ducks", department: "Nuôi vịt", amount: 200_000 }),
      ],
      {
        ducks: [
          { name: "Cám viên", quantity: 2, unit: "bao", unit_price: 50_000 },
          { name: "Xăng", quantity: 1, unit: "", unit_price: 100_000 },
        ],
      },
    );
    expect([ducks.name, ducks.net]).toEqual(["Nuôi vịt", -200_000]);
    expect(ducks.days[0].what.map(plain)).toEqual([
      "Cám viên, 2 bao: 100.000 ₫",
      "Xăng: 100.000 ₫",
    ]);
    expect(hens.net).toBe(-300_000);
    expect(
      hens.days.map(({ date, expense, what }) => [
        date,
        expense,
        what.map(plain),
      ]),
    ).toEqual([
      ["2026-12-05", 200_000, ["Tiền công: 100.000 ₫", "Tiền điện: 100.000 ₫"]],
      ["2026-12-02", 100_000, ["Chi phí gà: 100.000 ₫"]],
    ]);
  });

  it("puts the incomes of a source to its department, day by day", () => {
    const [ducks] = book([
      sold({ amount: 500_000 }),
      sold({ amount: 250_000 }),
      entry({ department: "Nuôi vịt", amount: 350_000 }),
      sold({ entry_date: "2026-12-03", amount: 100_000 }),
    ]);
    expect(ducks).toMatchObject({
      name: "Nuôi vịt",
      income: 850_000,
      expense: 350_000,
      net: 500_000,
      sources: ["Bán vịt"],
    });
    expect(ducks.days).toMatchObject([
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
      "poultry",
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
    { name: "Vườn", income: 900_000, expense: 200_000, count: 3 },
  ]);
});

describe("the resort, one business with one result (FR-D14)", () => {
  const entries = [
    sold({ category: "Nhà hàng", amount: 500_000 }),
    sold({ category: "Tiền phòng", amount: 900_000 }),
    sold({ category: "Nhà hàng", entry_date: "2026-12-05", amount: 600_000 }),
    sold({ category: "Khác", amount: 60_000 }),
    entry({ category: "Thực phẩm", department: "Nhà hàng", amount: 700_000 }),
    entry({ category: "Khác", department: "Buồng phòng", amount: 140_000 }),
    entry({ category: "Khác", department: "Kỹ thuật", amount: 10_000 }),
    entry({
      category: "Đồ uống",
      department: "Nhà hàng",
      entry_date: "2026-11-30",
    }),
  ];
  const days = departmentDays("resort", entries, {}, "2026-11-01");
  const parts = departmentsIn(days, DECEMBER);

  it("is divided into where money came from and went to, the largest first", () => {
    expect(
      parts.map(({ side, name, income, expense, days }) => [
        side,
        name,
        income + expense,
        days.length,
      ]),
    ).toEqual([
      ["income", "Nhà hàng", 1_100_000, 2],
      ["income", "Tiền phòng", 900_000, 1],
      ["income", "Khác", 60_000, 1],
      ["expense", "Thực phẩm", 700_000, 1],
      // Of two departments, and never one line with the income "Khác".
      ["expense", "Khác", 150_000, 1],
    ]);
  });

  it("loses nothing of the total", () => {
    const { income, expense } = sumOfDays(daysIn(days, DECEMBER));
    expect([income, expense]).toEqual([2_060_000, 850_000]);
    expect(parts.reduce((sum, { net }) => sum + net, 0)).toBe(income - expense);
  });

  it("does not list the kinds of expenses that a period lacks", () => {
    expect(quietDepartments(days, DECEMBER)).toEqual([]);
  });
});

describe("departments in a period (FR-D16)", () => {
  const entries = [
    sold({ entry_date: "2026-11-30", amount: 900_000 }),
    sold({ entry_date: "2026-12-01", amount: 400_000 }),
    sold({ category: "Khác", amount: 50_000 }),
    entry({ entry_date: "2026-11-30", department: "Nuôi ngỗng" }),
    entry({ entry_date: "2026-12-31", amount: 120_000 }),
  ];
  const days = departmentDays("poultry", entries, {}, "2026-11-01");

  it("adds up the first and the last day of it and no other", () => {
    expect(
      departmentsIn(days, DECEMBER).map(({ name, net }) => [name, net]),
    ).toEqual([
      ["Nuôi vịt", 400_000],
      ["Khác", 50_000],
      ["Nuôi gà", -120_000],
    ]);
  });

  it("says the same as the report, which adds up the entries themselves", () => {
    const ofReport = resultsByDepartment({
      book: "poultry",
      entries: entries.filter(({ entry_date }) => entry_date >= DECEMBER.from),
    });
    expect(departmentsIn(days, DECEMBER)).toMatchObject(ofReport);
  });

  it("names who has nothing in it", () => {
    expect(quietDepartments(days, DECEMBER)).toEqual(["Nuôi ngỗng"]);
    expect(
      quietDepartments(days, { from: "2026-11-30", to: "2026-11-30" }),
    ).toEqual(["Khác", "Nuôi gà"]);
  });
});
