import { describe, expect, it } from "vitest";

import {
  bucketsOf,
  comparisonOf,
  customRange,
  dayHref,
  daysBetween,
  opensDays,
  parseCompare,
  parseRange,
  parseView,
  rangeAt,
  reportQuery,
} from "@/lib/finance/range";

const TODAY = "2026-12-18";

describe("parseRange", () => {
  it("reads a month, quarter, year and custom dates", () => {
    expect(parseRange({ month: "2026-02" }, TODAY)).toMatchObject({
      kind: "month",
      from: "2026-02-01",
      to: "2026-02-28",
      label: "Tháng 2/2026",
    });
    expect(parseRange({ quarter: "2026-Q4" }, TODAY)).toMatchObject({
      from: "2026-10-01",
      to: "2026-12-31",
      prev: "quarter=2026-Q3",
      next: "quarter=2027-Q1",
    });
    expect(parseRange({ year: "2026" }, TODAY)).toMatchObject({
      from: "2026-01-01",
      to: "2026-12-31",
      prev: "year=2025",
    });
    expect(
      parseRange({ from: "2026-11-01", to: "2026-12-15" }, TODAY),
    ).toMatchObject({
      kind: "custom",
      label: "01/11/2026 – 15/12/2026",
      // 45 days: as many before and after.
      prev: "from=2026-09-17&to=2026-10-31",
      next: "from=2026-12-16&to=2027-01-29",
    });
    expect(customRange("2026-12-18", "2026-12-18")).toMatchObject({
      label: "18/12/2026",
      prev: "from=2026-12-17&to=2026-12-17",
    });
  });

  it("falls back to this month for anything invalid", () => {
    for (const bad of [
      {},
      { month: "2026-13" },
      { month: "0000-01" },
      { quarter: "2026-Q5" },
      { year: "abc" },
      { from: "2026-02-30", to: "2026-03-01" },
      { from: "2026-02-01" },
    ]) {
      expect(parseRange(bad, TODAY).query).toBe("month=2026-12");
    }
  });

  it("swaps reversed dates and limits them to a year", () => {
    expect(customRange("2026-12-15", "2026-11-01").from).toBe("2026-11-01");
    const long = customRange("2020-01-01", "2026-12-15");
    expect(daysBetween(long.from, long.to)).toBe(366);
  });

  it("gives back its own query", () => {
    for (const kind of ["month", "quarter", "year", "custom"] as const) {
      const range = rangeAt(kind, TODAY);
      const params = Object.fromEntries(new URLSearchParams(range.query));
      expect(parseRange(params, TODAY)).toEqual(range);
    }
  });
});

describe("comparisonOf", () => {
  const compare = (
    params: Record<string, string>,
    mode: "previous" | "yoy" | "none" = "previous",
    today = TODAY,
  ) => comparisonOf(parseRange(params, today), mode, today);

  it("compares a running period with the same number of days", () => {
    expect(compare({ month: "2026-12" })).toEqual({
      from: "2026-11-01",
      to: "2026-11-18",
      label: "cùng kỳ tháng 11/2026",
    });
    expect(compare({ quarter: "2026-Q4" })).toMatchObject({
      from: "2026-07-01",
      to: "2026-09-17", // Day 79 of both quarters.
    });
    expect(compare({ year: "2026" })).toMatchObject({
      from: "2025-01-01",
      to: "2025-12-18",
    });
  });

  it("compares a finished period with the whole one before", () => {
    expect(compare({ month: "2026-03" })).toEqual({
      from: "2026-02-01",
      to: "2026-02-28",
      label: "tháng 2/2026",
    });
    expect(compare({ quarter: "2026-Q1" })).toMatchObject({
      from: "2025-10-01",
      to: "2025-12-31",
    });
  });

  it("never goes past the end of a shorter month", () => {
    expect(
      compare({ month: "2026-03" }, "previous", "2026-03-30"),
    ).toMatchObject({ to: "2026-02-28" });
  });

  it("compares with last year, also on 29 February", () => {
    expect(compare({ month: "2026-12" }, "yoy")).toMatchObject({
      from: "2025-12-01",
      to: "2025-12-18",
    });
    expect(compare({ month: "2028-02" }, "yoy", "2028-02-29")).toMatchObject({
      from: "2027-02-01",
      to: "2027-02-28",
    });
  });

  it("compares custom dates with the days just before", () => {
    expect(compare({ from: "2026-12-01", to: "2026-12-10" })).toEqual({
      from: "2026-11-21",
      to: "2026-11-30",
      label: "10 ngày trước đó",
    });
  });

  it("can be turned off", () => {
    expect(compare({ month: "2026-12" }, "none")).toBeNull();
    expect(parseCompare({ compare: "none" })).toBe("none");
    expect(parseCompare({ compare: "x" })).toBe("previous");
    expect(reportQuery("year=2026", "previous")).toBe("year=2026");
    expect(reportQuery("year=2026", "yoy")).toBe("year=2026&compare=yoy");
  });
});

describe("the parts of the report", () => {
  it("are named in the address, except the first one", () => {
    expect(parseView("phan-tich")).toBe("phan-tich");
    expect(parseView("x")).toBe("tong-quan");
    expect(parseView(null)).toBe("tong-quan");
    expect(reportQuery("year=2026", "none", "thang")).toBe(
      "year=2026&compare=none&view=thang",
    );
    expect(reportQuery("year=2026", "previous", "tong-quan")).toBe("year=2026");
  });

  it("opens a day in the report of its month", () => {
    expect(dayHref("2026-11-28")).toBe(
      "/finance/reports?month=2026-11&view=ngay&day=2026-11-28",
    );
    expect(dayHref("2026-11-28", "yoy")).toContain("compare=yoy");
    expect(opensDays(rangeAt("month", "2026-12-18"))).toBe(true);
    expect(opensDays(rangeAt("quarter", "2026-12-18"))).toBe(false);
  });
});

describe("bucketsOf", () => {
  it("uses days, weeks or months and covers every day once", () => {
    for (const [from, to, unit] of [
      ["2026-12-01", "2026-12-31", "ngày"],
      ["2026-10-01", "2026-12-31", "tuần"],
      ["2026-01-01", "2026-12-31", "tháng"],
      ["2025-12-16", "2026-12-15", "tháng"],
    ]) {
      const result = bucketsOf({ from, to });
      expect(result.unit).toBe(unit);
      expect(result.buckets[0].from).toBe(from);
      expect(result.buckets.at(-1)!.to).toBe(to);
      expect(
        result.buckets.reduce((n, b) => n + daysBetween(b.from, b.to), 0),
      ).toBe(daysBetween(from, to));
      const labels = result.buckets.map((b) => b.label);
      expect(new Set(labels).size).toBe(labels.length);
    }
  });

  it("starts weeks on Monday", () => {
    const { buckets } = bucketsOf({ from: "2026-10-01", to: "2026-12-31" });
    expect(buckets[0]).toEqual({
      label: "1/10–4/10", // Thursday to Sunday
      from: "2026-10-01",
      to: "2026-10-04",
    });
    expect(buckets[1].from).toBe("2026-10-05");
  });
});
