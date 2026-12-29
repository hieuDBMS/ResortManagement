import { describe, expect, it } from "vitest";

import { dayTotals } from "@/lib/finance/day-book";
import { buildInsights, dayRemarks } from "@/lib/finance/insights";
import { addDays } from "@/lib/finance/range";
import type { BreakdownRow, Totals } from "@/lib/finance/report";
import type { FinanceEntry } from "@/lib/finance/types";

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
      title: "Lỗ 20 tr, chi nhiều hơn thu",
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

  it("does not sound the alarm when the harvest is over (FR-F24)", () => {
    const found = buildInsights({
      current: t(100, 50),
      compared: {
        current: t(100, 50),
        previous: t(100, 50),
        label: "tháng 11/2026",
      },
      income: [row("Bán lúa", 45, 0), row("Bán tôm", 0, 30), row("Spa", 9, 0)],
      expense: [],
      occasional: new Set(["Bán lúa", "Bán tôm"]),
    });
    expect(found).toEqual([
      expect.objectContaining({
        tone: "warning",
        title: "Thu “Spa” giảm 100%",
      }),
      expect.objectContaining({ tone: "good", title: "Thu “Bán tôm” tăng" }),
      {
        tone: "info",
        title: "Thu “Bán lúa” giảm 100%",
        detail:
          "45 tr → 0, so với tháng 11/2026. Nguồn này chỉ có tiền theo đợt.",
      },
    ]);
  });

  it("warns when less of the income is left", () => {
    expect(build(t(100, 80), t(100, 60))[0].title).toBe(
      "Tỷ lệ lãi giảm từ 40% xuống 20%",
    );
    expect(build(t(100, 120), t(100, 60)).map(({ title }) => title)).toContain(
      "Từ lãi 40% thành lỗ 20% tổng thu",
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

describe("dayRemarks", () => {
  const entry = (
    kind: FinanceEntry["kind"],
    entry_date: string,
    amount: number,
    description = "",
  ): FinanceEntry => ({
    id: `${kind}-${entry_date}-${amount}`,
    kind,
    number: "",
    entry_date,
    amount: amount * M,
    category: "Lương & bảo hiểm",
    department: null,
    payment_method: null,
    account_id: "a",
    account: "Quỹ",
    description,
  });
  const from = "2026-12-01";
  /** Ten days that take in 5 tr and pay out 2 tr each. */
  const usual = Array.from({ length: 10 }, (_, i) => [
    entry("income", addDays(from, i), 5),
    entry("expense", addDays(from, i), 2),
  ]).flat();
  const remarks = (entries: FinanceEntry[]) =>
    dayRemarks(dayTotals(entries, from, "2026-12-10"), entries, "2026-12-10");

  it("has nothing to say about ordinary days", () => {
    expect(remarks(usual)).toEqual([]);
  });

  it("names a day that paid out far more than the others, and why", () => {
    const salary = entry("expense", "2026-12-05", 30, "Lương tháng 11");
    expect(remarks([...usual, salary])).toEqual([
      {
        tone: "info",
        title: "Ngày 05/12 chi 32 tr",
        detail: "Gấp 16 lần một ngày khác. Lớn nhất: Lương tháng 11, 30 tr.",
        day: "2026-12-05",
      },
    ]);
  });

  it("asks about a day without income, but not about today", () => {
    const missing = usual.filter(
      (e) =>
        e.kind === "expense" ||
        !["2026-12-04", "2026-12-10"].includes(e.entry_date),
    );
    expect(remarks(missing)).toEqual([
      {
        tone: "warning",
        title: "1 ngày chưa có khoản thu nào",
        detail: "04/12. Kiểm tra xem có quên ghi không.",
        day: "2026-12-04",
      },
    ]);
  });
});
