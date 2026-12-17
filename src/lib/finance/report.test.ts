import { describe, expect, it } from "vitest";

import {
  isIsoDate,
  defaultDateFor,
  monthPeriod,
  monthsEndingAt,
  parsePeriod,
  todayInResort,
} from "@/lib/finance/period";
import {
  byAccount,
  dailySeries,
  monthlySeries,
  receivableAging,
  sameDaysOf,
  sumBy,
  totals,
} from "@/lib/finance/report";
import type { FinanceEntry } from "@/lib/finance/types";

function entry(
  kind: FinanceEntry["kind"],
  entry_date: string,
  amount: number,
  extra: Partial<FinanceEntry> = {},
): FinanceEntry {
  return {
    id: `${kind}-${entry_date}-${amount}`,
    kind,
    number: "X",
    entry_date,
    amount,
    category: "Khác",
    department: null,
    payment_method: null,
    account_id: "acc-1",
    account: "Quỹ",
    description: "",
    ...extra,
  };
}

describe("periods", () => {
  it("builds a month with its bounds and neighbours", () => {
    expect(monthPeriod("2026-02")).toMatchObject({
      from: "2026-02-01",
      to: "2026-02-28",
      days: 28,
      label: "Tháng 2/2026",
      short: "T2",
      prev: "2026-01",
      next: "2026-03",
    });
    expect(monthPeriod("2026-12").next).toBe("2027-01");
    expect(monthPeriod("2027-01").prev).toBe("2026-12");
  });

  it("falls back to the current month for a missing or bad ?month", () => {
    expect(parsePeriod("2026-11", "2026-12-17").key).toBe("2026-11");
    expect(parsePeriod(["2026-10"], "2026-12-17").key).toBe("2026-10");
    for (const bad of [undefined, "", "2026-13", "abc", "2026-1"]) {
      expect(parsePeriod(bad, "2026-12-17").key).toBe("2026-12");
    }
  });

  it("lists months oldest first across a year end", () => {
    expect(monthsEndingAt(monthPeriod("2027-02"), 4).map((m) => m.key)).toEqual(
      ["2026-11", "2026-12", "2027-01", "2027-02"],
    );
  });

  it("uses the resort's time zone for today", () => {
    // 18:30 UTC on 16 Dec is already 17 Dec in Vietnam (UTC+7).
    expect(todayInResort(new Date("2026-12-16T18:30:00Z"))).toBe("2026-12-17");
  });

  it("proposes a date inside the month on screen", () => {
    const dec = monthPeriod("2026-12");
    expect(defaultDateFor(dec, "2026-12-17")).toBe("2026-12-17");
    expect(defaultDateFor(monthPeriod("2026-11"), "2026-12-17")).toBe(
      "2026-11-30",
    );
    expect(defaultDateFor(monthPeriod("2027-01"), "2026-12-17")).toBe(
      "2027-01-01",
    );
  });

  it("checks real calendar dates", () => {
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("17/12/2026")).toBe(false);
  });
});

describe("report aggregation", () => {
  const entries = [
    entry("income", "2026-12-01", 1_000, {
      category: "Tiền phòng",
      payment_method: "Tiền mặt",
    }),
    entry("income", "2026-12-17", 3_000, {
      category: "Nhà hàng",
      payment_method: null,
    }),
    entry("expense", "2026-12-17", 500, {
      category: "Thực phẩm",
      account_id: "acc-2",
    }),
    entry("income", "2026-11-10", 700),
    entry("expense", "2026-11-20", 200),
  ];

  it("totals income, expense and the difference", () => {
    expect(totals(entries)).toEqual({
      income: 4_700,
      expense: 700,
      net: 4_000,
    });
  });

  it("sums by label, largest first, with a fallback for missing labels", () => {
    expect(sumBy(entries, "income", (e) => e.payment_method)).toEqual([
      { label: "Khác", value: 3_700 },
      { label: "Tiền mặt", value: 1_000 },
    ]);
  });

  it("puts every day of the month on the daily chart", () => {
    const days = dailySeries(entries, monthPeriod("2026-12"));
    expect(days).toHaveLength(31);
    expect(days[0]).toEqual({ label: "1/12", values: [1_000, 0] });
    expect(days[16]).toEqual({ label: "17/12", values: [3_000, 500] });
  });

  it("sums per month for the trend chart", () => {
    const months = monthsEndingAt(monthPeriod("2026-12"), 2);
    expect(monthlySeries(entries, months)).toEqual([
      { label: "T11", values: [700, 200] },
      { label: "T12", values: [4_000, 500] },
    ]);
  });

  it("compares with the same days of the previous month", () => {
    expect(sameDaysOf(monthPeriod("2026-11"), 17).to).toBe("2026-11-17");
    expect(sameDaysOf(monthPeriod("2026-02"), 31).to).toBe("2026-02-28");
  });

  it("splits money in and out per account", () => {
    const map = byAccount(entries);
    expect(map.get("acc-1")).toEqual({ in: 4_700, out: 200 });
    expect(map.get("acc-2")).toEqual({ in: 0, out: 500 });
  });

  it("ages what is still to collect", () => {
    const aging = receivableAging(
      [
        { issued_on: "2026-12-17", total: 100, paid: 0 },
        { issued_on: "2026-12-01", total: 100, paid: 40 },
        { issued_on: "2026-09-01", total: 50, paid: 0 },
        { issued_on: "2026-12-10", total: 100, paid: 100 },
      ],
      "2026-12-17",
    );
    expect(aging.map((b) => b.value)).toEqual([100, 60, 0, 50]);
  });
});
