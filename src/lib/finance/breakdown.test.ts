import { describe, expect, it } from "vitest";

import { signedScale } from "@/lib/chart";
import { monthPeriod } from "@/lib/finance/period";
import {
  breakdown,
  bucketSeries,
  capitalSpending,
  cumulativeNet,
  margin,
  monthMatrix,
  topEntries,
  totals,
} from "@/lib/finance/report";
import type { FinanceEntry } from "@/lib/finance/types";

let id = 0;
const entry = (
  kind: FinanceEntry["kind"],
  entry_date: string,
  amount: number,
  category: string,
): FinanceEntry => ({
  id: String(id++),
  kind,
  number: "X",
  entry_date,
  amount,
  category,
  department: null,
  payment_method: null,
  account_id: "a",
  account: "Quỹ",
  description: "",
});

const december = [
  entry("income", "2026-12-01", 600, "Tiền phòng"),
  entry("income", "2026-12-03", 300, "Nhà hàng"),
  entry("income", "2026-12-03", 100, "Nhà hàng"),
  entry("expense", "2026-12-02", 700, "Đầu tư tài sản"),
  entry("expense", "2026-12-03", 50, "Khác"),
];
const november = [
  entry("income", "2026-11-01", 200, "Tiền phòng"),
  entry("income", "2026-11-02", 80, "Spa"),
];

describe("breakdown", () => {
  const rows = breakdown(december, "income", (e) => e.category, {
    current: december,
    previous: november,
  });

  it("gives value, share and change, and keeps income that stopped", () => {
    expect(
      rows.map(({ label, value, share }) => [label, value, share]),
    ).toEqual([
      ["Tiền phòng", 600, 0.6],
      ["Nhà hàng", 400, 0.4],
      ["Spa", 0, 0],
    ]);
    expect(rows[0].change).toEqual({ current: 600, previous: 200 });
    expect(rows[2].change).toEqual({ current: 0, previous: 80 });
  });

  it("holds the entries behind a row, largest first", () => {
    expect(rows[1].count).toBe(2);
    expect(rows[1].top.map((e) => e.amount)).toEqual([300, 100]);
  });

  it("has no change without a comparison", () => {
    expect(
      breakdown(december, "income", (e) => e.category, null)[0].change,
    ).toBeNull();
  });
});

describe("report figures", () => {
  it("adds up the difference day by day", () => {
    expect(cumulativeNet(december, "2026-12-01", "2026-12-04")).toEqual([
      600, -100, 250, 250,
    ]);
  });

  it("sums per bucket", () => {
    expect(
      bucketSeries(december, [
        { label: "a", from: "2026-12-01", to: "2026-12-02" },
        { label: "b", from: "2026-12-03", to: "2026-12-03" },
      ]),
    ).toEqual([
      { label: "a", values: [600, 700] },
      { label: "b", values: [400, 50] },
    ]);
  });

  it("has no margin without income", () => {
    expect(margin(totals(december))).toBe(0.25);
    expect(margin(totals([]))).toBeNull();
  });

  it("finds the largest entries and the assets bought", () => {
    expect(topEntries(december, "expense", 1)[0].amount).toBe(700);
    expect(capitalSpending(december)).toBe(700);
  });
});

describe("monthMatrix", () => {
  const matrix = monthMatrix(
    [...november, ...december],
    [monthPeriod("2026-11"), monthPeriod("2026-12")],
  );

  it("adds up by row and by column", () => {
    for (const kind of ["income", "expense"] as const) {
      matrix.totals[kind].values.forEach((total, month) => {
        const column = matrix[kind].map((row) => row.values[month]);
        expect(column.reduce((a, b) => a + b, 0)).toBe(total);
      });
      expect(matrix[kind].reduce((sum, row) => sum + row.total, 0)).toBe(
        matrix.totals[kind].total,
      );
    }
    expect(matrix.totals.net.values).toEqual([280, 250]);
  });

  it("shows the difference before assets only when some were bought", () => {
    expect(matrix.beforeCapital?.values).toEqual([280, 950]);
    expect(
      monthMatrix(november, [monthPeriod("2026-11")]).beforeCapital,
    ).toBeNull();
  });
});

describe("signedScale", () => {
  it("covers negative values and always has zero", () => {
    expect(signedScale(-30, 100)).toEqual({
      min: -50,
      max: 100,
      ticks: [-50, 0, 50, 100],
    });
    expect(signedScale(-30, -10).max).toBe(0);
    expect(signedScale(0, 0).ticks).toEqual([0]);
  });
});
