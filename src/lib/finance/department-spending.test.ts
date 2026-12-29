import { describe, expect, it } from "vitest";

import { spendingByDepartment } from "@/lib/finance/department-spending";
import type { ExpenseRow } from "@/lib/finance/types";

const row = (more: Partial<ExpenseRow>): ExpenseRow => ({
  id: "1",
  number: "PC-1",
  expense_date: "2026-12-02",
  amount: 100_000,
  description: "Chi phí vườn",
  supplier_name: null,
  items: [],
  status: "paid",
  category_id: "farm",
  department_id: "garden",
  account_id: null,
  payment_method_id: null,
  void_reason: null,
  category: "Trồng trọt & chăn nuôi",
  department: "Vườn",
  account: null,
  created_by_name: null,
  ...more,
});
const plain = (text: string) => text.replace(/\s/g, " ");

describe("spendingByDepartment", () => {
  it("puts departments and days together, the largest and the latest first", () => {
    const result = spendingByDepartment([
      row({
        amount: 800_000,
        expense_date: "2026-12-09",
        department_id: "hens",
        department: "Nuôi gà",
        items: [
          { name: "Cám viên", quantity: 2, unit: "bao", unit_price: 350_000 },
          { name: "Xăng", quantity: 1, unit: "", unit_price: 100_000 },
        ],
      }),
      row({ expense_date: "2026-12-02" }),
      row({ expense_date: "2026-12-05", description: "Tiền công" }),
      row({ expense_date: "2026-12-05", description: "Tiền điện" }),
    ]);
    expect(
      result.map(({ name, total, lines }) => [name, total, lines]),
    ).toEqual([
      ["Nuôi gà", 800_000, 2],
      ["Vườn", 300_000, 3],
    ]);
    expect(result[0].share).toBeCloseTo(8 / 11);
    expect(result[0].days[0].what.map(plain)).toEqual([
      "Cám viên, 2 bao: 700.000 ₫",
      "Xăng: 100.000 ₫",
    ]);
    expect(
      result[1].days.map(({ date, total, what }) => [
        date,
        total,
        what.map(plain),
      ]),
    ).toEqual([
      ["2026-12-05", 200_000, ["Tiền công: 100.000 ₫", "Tiền điện: 100.000 ₫"]],
      ["2026-12-02", 100_000, ["Chi phí vườn: 100.000 ₫"]],
    ]);
  });

  it("names the largest things of a day with many", () => {
    const items = Array.from({ length: 11 }, (_, i) => ({
      name: `Món ${i}`,
      quantity: 1,
      unit: "",
      unit_price: (i + 1) * 1000,
    }));
    const [{ lines, days }] = spendingByDepartment([
      row({ items: items.slice(0, 9), amount: 45_000 }),
      row({ items: items.slice(9), amount: 21_000 }),
    ]);
    expect(lines).toBe(11);
    expect(days[0]).toMatchObject({ total: 66_000, more: 5 });
    expect(days[0].what).toHaveLength(6);
    expect(plain(days[0].what[0])).toBe("Món 10: 11.000 ₫");
  });

  it("counts only what is paid", () => {
    expect(
      spendingByDepartment([row({ status: "draft" }), row({ status: "void" })]),
    ).toEqual([]);
  });
});
