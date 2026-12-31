import { describe, expect, it } from "vitest";

import {
  departmentOf,
  hasWages,
  resultsByDepartment,
  resultText,
} from "@/lib/finance/result";
import type { FinanceEntry } from "@/lib/finance/types";

const plain = (text: string) => text.replace(/\s/g, " ");
const income = (category: string, amount: number) =>
  ({ kind: "income", category, department: null, amount }) as FinanceEntry;
const expense = (
  department: string | null,
  amount: number,
  category = "Khác",
) => ({ kind: "expense", category, department, amount }) as FinanceEntry;

describe("profit or loss in words (FR-D15)", () => {
  it("never needs a minus sign", () => {
    expect([1_250_000, -300_000, 0].map((n) => plain(resultText(n)))).toEqual([
      "Lãi 1.250.000 ₫",
      "Lỗ 300.000 ₫",
      "0 ₫",
    ]);
  });

  it("knows whether the pay is among the expenses", () => {
    expect(hasWages([expense("Nhà hàng", 5)])).toBe(false);
    expect(hasWages([expense("Nhà hàng", 5, "Lương & bảo hiểm")])).toBe(true);
  });
});

describe("departmentOf", () => {
  it.each([
    ["Bán gà", "Nuôi gà"],
    ["bán  trứng Gà", "Nuôi gà"],
    ["Bán trứng vịt", "Nuôi vịt"],
    ["Bán phân", "Khác"],
    ["Gà nướng", "Khác"],
    ["Khác", "Khác"],
  ])("%s belongs to %s", (source, department) =>
    expect(departmentOf(source)).toBe(department),
  );
});

describe("resultsByDepartment", () => {
  const entries = [
    income("Bán vịt", 900),
    income("Bán trứng gà", 500),
    income("Khác", 10),
    expense("Nuôi vịt", 300),
    expense("Nuôi gà", 700),
    expense(null, 4),
  ];
  const results = resultsByDepartment({ book: "poultry", entries });

  it("goes from the largest profit to the largest loss", () => {
    expect(results.map(({ name, net }) => [name, net])).toEqual([
      ["Nuôi vịt", 600],
      ["Khác", 6],
      ["Nuôi gà", -200],
    ]);
  });

  it("adds up to the result of the area", () => {
    const total = entries.reduce(
      (sum, { kind, amount }) => sum + (kind === "income" ? amount : -amount),
      0,
    );
    expect(results.reduce((sum, { net }) => sum + net, 0)).toBe(total);
  });

  it("compares nothing in an area that is one business: the resort, the ponds", () => {
    expect(resultsByDepartment({ book: "poultry", entries: [] })).toEqual([]);
    for (const book of ["resort", "fish"] as const) {
      expect(resultsByDepartment({ book, entries })).toEqual([]);
    }
  });
});
