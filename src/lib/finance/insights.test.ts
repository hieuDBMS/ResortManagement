import { describe, expect, it } from "vitest";

import { buildInsights } from "@/lib/finance/insights";
import type { BreakdownRow, Totals } from "@/lib/finance/report";

const M = 1_000_000;
const t = (income: number, expense: number): Totals => ({
  income: income * M,
  expense: expense * M,
  net: (income - expense) * M,
});
const row = (
  label: string,
  previous: number,
  current: number,
): BreakdownRow => ({
  label,
  value: current * M,
  share: 0,
  change: { current: current * M, previous: previous * M },
  count: 1,
  top: [],
});
const build = (
  now: Totals,
  before: Totals | null,
  income: BreakdownRow[] = [],
  expense: BreakdownRow[] = [],
) =>
  buildInsights({
    current: now,
    compared: before && {
      current: now,
      previous: before,
      label: "tháng 11/2026",
    },
    income,
    expense,
  });

describe("buildInsights", () => {
  it("puts a loss first", () => {
    const found = build(t(10, 30), t(10, 9), [], [row("Điện", 5, 26)]);
    expect(found[0]).toMatchObject({
      tone: "critical",
      title: "Chi nhiều hơn thu 20 tr",
    });
    expect(found.map((i) => i.title)).toContain("Chi “Điện” tăng 420%");
  });

  it("needs a change that is large in percent and in money", () => {
    const quiet = build(
      t(100, 50),
      t(100, 50),
      [],
      [row("Văn phòng phẩm", 1, 3), row("Lương", 100, 110)],
    );
    expect(quiet).toHaveLength(1);
    expect(quiet[0].title).toBe("Không có biến động lớn");
  });

  it("reports income up as good, income gone as a warning, less spending not at all", () => {
    const found = build(
      t(100, 50),
      t(100, 50),
      [row("Spa", 20, 0), row("Tiền phòng", 50, 80)],
      [row("Sửa chữa", 30, 0)],
    );
    expect(found.map(({ tone, title }) => [tone, title])).toEqual([
      ["warning", "Thu “Spa” giảm 100%"],
      ["good", "Thu “Tiền phòng” tăng 60%"],
    ]);
  });

  it("warns when less of the income is left", () => {
    expect(build(t(100, 80), t(100, 60))[0].title).toBe(
      "Tỷ lệ còn lại giảm từ 40% xuống 20%",
    );
  });

  it("does not call everything growth without earlier records", () => {
    const found = build(t(100, 50), t(0, 0), [row("Spa", 0, 100)]);
    expect(found[0].title).toBe("Chưa có gì để so sánh");
    expect(build(t(100, 50), null)[0].title).toBe("Chưa có gì để so sánh");
  });

  it("stays short", () => {
    const many = Array.from({ length: 9 }, (_, i) => row(`M${i}`, 10, 30 + i));
    const found = build(t(500, 300), t(500, 300), [], many);
    expect(found).toHaveLength(4);
    expect(found[0].title).toContain("M8");
  });
});
