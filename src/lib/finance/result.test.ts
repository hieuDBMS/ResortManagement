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
    ["Tiền phòng", "Buồng phòng"],
    ["nhà  hàng", "Nhà hàng"],
    ["Quầy bar", "Quầy bar"],
    ["Bán cá rô phi", "Ao tôm"],
    ["Bán tôm", "Ao tôm"],
    ["Bán lúa", "Ruộng"],
    ["Bán rau", "Vườn"],
    ["Bán gà", "Nuôi gà"],
    ["Bán trứng gà", "Nuôi gà"],
    ["Bán trứng vịt", "Nuôi vịt"],
    // Coffee is no fish, and a word inside another one says nothing.
    ["Bán cà phê", "Khác"],
    ["Bán cám", "Khác"],
    ["Tour & hoạt động", "Khác"],
    ["Gà nướng", "Khác"],
    ["Khác", "Khác"],
  ])("%s belongs to %s", (source, department) =>
    expect(departmentOf(source)).toBe(department),
  );
});

describe("resultsByDepartment", () => {
  const entries = [
    income("Nhà hàng", 900),
    income("Tiền phòng", 500),
    income("Khác", 10),
    expense("Nhà hàng", 700),
    expense("Vườn", 300),
    expense("Kỹ thuật", 40),
    expense(null, 4),
  ];
  const results = resultsByDepartment({ book: "resort", entries });

  it("goes from the largest profit to the largest loss", () => {
    expect(results.map(({ name, net }) => [name, net])).toEqual([
      ["Buồng phòng", 500],
      ["Nhà hàng", 200],
      ["Khác", 6],
      ["Kỹ thuật", -40],
      ["Vườn", -300],
    ]);
  });

  it("adds up to the result of the resort", () => {
    const total = entries.reduce(
      (sum, { kind, amount }) => sum + (kind === "income" ? amount : -amount),
      0,
    );
    expect(results.reduce((sum, { net }) => sum + net, 0)).toBe(total);
  });

  it("calls the costs of the whole resort no loss, unless they earn", () => {
    const shared = (rows: FinanceEntry[]) =>
      resultsByDepartment({ book: "resort", entries: rows })
        .filter((row) => row.shared)
        .map(({ name }) => name);
    expect(shared(entries)).toEqual(["Kỹ thuật"]);
    expect(resultsByDepartment({ book: "resort", entries: [] })).toEqual([]);
  });

  it("has nothing to compare in the book of the fish (FR-F29)", () => {
    expect(resultsByDepartment({ book: "fish", entries })).toEqual([]);
  });
});
