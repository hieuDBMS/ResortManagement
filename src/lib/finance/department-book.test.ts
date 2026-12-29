import { describe, expect, it } from "vitest";

import { departmentBook } from "@/lib/finance/department-book";
import type { ExpenseRow, FinanceEntry } from "@/lib/finance/types";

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
const plain = (text: string) => text.replace(/\s/g, " ");
const items = (id: string, list: ExpenseRow["items"]) =>
  ({ id, items: list }) as ExpenseRow;

describe("departmentBook (FR-D14, FR-D15)", () => {
  it("has the days of a department, the latest first, with what was bought", () => {
    const [hens, garden] = departmentBook(
      [
        entry({ entry_date: "2026-12-02" }),
        entry({ entry_date: "2026-12-05", description: "Tiền công" }),
        entry({ entry_date: "2026-12-05", description: "Tiền điện" }),
        entry({ id: "hens", department: "Nuôi gà", amount: 200_000 }),
      ],
      [
        items("hens", [
          { name: "Cám viên", quantity: 2, unit: "bao", unit_price: 50_000 },
          { name: "Xăng", quantity: 1, unit: "", unit_price: 100_000 },
        ]),
      ],
    );
    expect([hens.name, hens.net, hens.lines]).toEqual(["Nuôi gà", -200_000, 2]);
    expect(hens.days[0].what.map(plain)).toEqual([
      "Cám viên, 2 bao: 100.000 ₫",
      "Xăng: 100.000 ₫",
    ]);
    expect([garden.net, garden.lines]).toEqual([-300_000, 3]);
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
    const income = {
      kind: "income",
      category: "Nhà hàng",
      department: null,
    } as const;
    const [restaurant] = departmentBook(
      [
        entry({ ...income, amount: 500_000 }),
        entry({ ...income, amount: 250_000 }),
        entry({ department: "Nhà hàng", amount: 350_000 }),
        entry({ ...income, entry_date: "2026-12-03", amount: 100_000 }),
      ],
      [],
    );
    expect(restaurant).toMatchObject({
      name: "Nhà hàng",
      income: 850_000,
      expense: 350_000,
      net: 500_000,
      incomes: 3,
      lines: 1,
    });
    expect(restaurant.days).toMatchObject([
      { date: "2026-12-03", income: 100_000, incomes: 1, expense: 0, what: [] },
      { date: "2026-12-02", income: 750_000, incomes: 2, expense: 350_000 },
    ]);
  });

  it("names the largest things of a day with many", () => {
    const list = Array.from({ length: 11 }, (_, i) => ({
      name: `Thứ ${i}`,
      quantity: 1,
      unit: "",
      unit_price: (i + 1) * 1000,
    }));
    const [{ lines, days }] = departmentBook(
      [entry({ id: "a", amount: 45_000 }), entry({ id: "b", amount: 21_000 })],
      [items("a", list.slice(0, 9)), items("b", list.slice(9))],
    );
    expect(lines).toBe(11);
    expect(days[0]).toMatchObject({ expense: 66_000, more: 5 });
    expect(days[0].what).toHaveLength(6);
    expect(plain(days[0].what[0])).toBe("Thứ 10: 11.000 ₫");
  });
});
