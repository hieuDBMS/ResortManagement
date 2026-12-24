import { describe, expect, it } from "vitest";

import {
  bookFacts,
  calendarMonths,
  dayDetails,
  dayParts,
  dayTotals,
  heatOf,
  netOf,
  quietDays,
  ledgerRows,
  weekdayIncome,
  weekendIncome,
  type BookEntry,
  type DayTotal,
} from "@/lib/finance/day-book";
import { addDays } from "@/lib/finance/range";
import type { ExpenseRow } from "@/lib/finance/types";

const entry = (
  kind: "income" | "expense",
  entry_date: string,
  amount: number,
  category = "Phòng",
): BookEntry => ({
  id: `${kind}-${entry_date}-${amount}`,
  kind,
  number: "PT-1",
  entry_date,
  amount,
  category,
  payment_method: "Tiền mặt",
  description: "",
});

const day = (date: string, income: number, expense = 0): DayTotal => ({
  date,
  income,
  expense,
  count: Number(income > 0) + Number(expense > 0),
});

/** `count` days from Monday 30/11/2026 on, each with what `income` says. */
const daysFrom = (count: number, income: (index: number) => number) =>
  Array.from({ length: count }, (_, i) =>
    day(addDays("2026-11-30", i), income(i), 10),
  );

describe("dayTotals", () => {
  it("adds up each side of a day and keeps the days without entries", () => {
    const days = dayTotals(
      [
        entry("income", "2026-12-01", 500),
        entry("income", "2026-12-01", 300),
        entry("expense", "2026-12-01", 200),
        entry("expense", "2026-12-03", 100),
        entry("income", "2026-12-09", 1), // after the period
      ],
      "2026-12-01",
      "2026-12-03",
    );
    expect(days).toEqual([
      { date: "2026-12-01", income: 800, expense: 200, count: 3 },
      { date: "2026-12-02", income: 0, expense: 0, count: 0 },
      { date: "2026-12-03", income: 0, expense: 100, count: 1 },
    ]);
    expect(days.map(netOf)).toEqual([600, 0, -100]);
  });
});

describe("bookFacts", () => {
  it("finds the best day of each side and the days with something left", () => {
    const facts = bookFacts([
      day("2026-12-01", 500, 100),
      day("2026-12-02", 900, 1_000),
      day("2026-12-03", 100, 100),
    ]);
    expect(facts).toMatchObject({ days: 3, surplus: 1 });
    expect(facts.average).toEqual({ income: 500, expense: 400 });
    expect(facts.bestIncome?.date).toBe("2026-12-02");
    expect(facts.mostSpent?.date).toBe("2026-12-02");
  });

  it("has no best day when nothing was written down", () => {
    expect(bookFacts([day("2026-12-01", 0)])).toMatchObject({
      bestIncome: null,
      mostSpent: null,
      surplus: 0,
    });
    expect(bookFacts([]).average).toEqual({ income: 0, expense: 0 });
  });
});

describe("weekdays", () => {
  // Three weeks: 100 on ordinary days, 400 on Saturdays and Sundays.
  const weeks = daysFrom(21, (i) => (i % 7 >= 5 ? 400 : 100));

  it("averages each day of the week, Monday first", () => {
    const averages = weekdayIncome(weeks);
    expect(averages?.map((d) => d.label)).toEqual([
      "T2",
      "T3",
      "T4",
      "T5",
      "T6",
      "T7",
      "CN",
    ]);
    expect(averages?.[0].values).toEqual([100]);
    expect(averages?.[6].values).toEqual([400]);
    expect(weekendIncome(weeks)).toEqual({ weekend: 400, weekday: 100 });
  });

  it("says nothing about less than two weeks", () => {
    expect(weekdayIncome(weeks.slice(0, 13))).toBeNull();
    expect(weekendIncome(weeks.slice(0, 13))).toBeNull();
  });

  it("draws no weekdays for a period without income", () => {
    expect(weekdayIncome(daysFrom(20, () => 0))).toBeNull();
  });
});

it("adds the days up one after another, and lists the latest first", () => {
  const rows = ledgerRows([
    day("2026-12-01", 100, 30),
    day("2026-12-02", 0, 90),
    day("2026-12-03", 50),
  ]);
  expect(rows.map((row) => [row.date, row.net, row.running])).toEqual([
    ["2026-12-03", 50, 30],
    ["2026-12-02", -90, -20],
    ["2026-12-01", 70, 70],
  ]);
});

describe("quietDays", () => {
  it("lists past days without income where most days have some", () => {
    const days = daysFrom(10, (i) => (i === 3 || i === 9 ? 0 : 100));
    // The last day is today: its income may still come.
    expect(quietDays(days, days[9].date)).toEqual([days[3].date]);
  });

  it("stays silent where quiet days are normal, and in the first week", () => {
    const often = daysFrom(20, (i) => (i % 2 === 0 ? 0 : 100));
    expect(quietDays(often, "2027-01-01")).toEqual([]);
    const short = daysFrom(5, (i) => (i === 0 ? 0 : 100));
    expect(quietDays(short, "2027-01-01")).toEqual([]);
  });
});

describe("calendarMonths", () => {
  it("lays a month out in weeks from Monday to Sunday", () => {
    const [december] = calendarMonths({ from: "2026-12-01", to: "2026-12-31" });
    expect(december.label).toBe("Tháng 12/2026");
    // 1 December 2026 is a Tuesday.
    expect(december.weeks[0]).toEqual([
      null,
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]);
    expect(december.weeks).toHaveLength(5);
    expect(december.weeks[4]).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      null,
      null,
      null,
    ]);
  });

  it("leaves out the days before and after the period", () => {
    const months = calendarMonths({ from: "2026-11-29", to: "2026-12-02" });
    expect(months.map((m) => m.key)).toEqual(["2026-11", "2026-12"]);
    expect(months.flatMap((m) => m.weeks.flat()).filter(Boolean)).toEqual([
      "2026-11-29",
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
    ]);
  });
});

describe("heatOf", () => {
  it("goes from −4 to 4, and colours even a small difference", () => {
    expect(heatOf(0, 100)).toBe(0);
    expect(heatOf(1, 100)).toBe(1);
    expect(heatOf(100, 100)).toBe(4);
    expect(heatOf(-100, 100)).toBe(-4);
    expect(heatOf(-5, 100)).toBe(-1);
    expect(heatOf(500, 100)).toBe(4);
    expect(heatOf(5, 0)).toBe(0);
  });
});

describe("dayDetails", () => {
  it("keeps what was sold, suppliers, items and what is still owed", () => {
    const bill = (
      id: string,
      status: "paid" | "draft",
      supplier_name: string | null,
      items: ExpenseRow["items"] = [],
    ) => ({ id, status, supplier_name, items, amount: 5 }) as ExpenseRow;
    const fish = { name: "Cá", quantity: 1, unit: "kg", unit_price: 5 };
    const details = dayDetails(
      [
        bill("a", "paid", "Chị Hoa", [fish]),
        bill("b", "paid", null),
        bill("c", "draft", "Chị Hoa"),
      ],
      { i: [fish] },
    );
    expect(details.sold).toEqual({ i: [fish] });
    expect(details.bought).toEqual({
      a: { supplier: "Chị Hoa", items: [fish] },
      c: { supplier: "Chị Hoa", items: [] },
    });
    expect(details.unpaid.map((b) => [b.id, b.supplier])).toEqual([
      ["c", "Chị Hoa"],
    ]);
  });
});

describe("dayParts", () => {
  it("puts one side of a day under its categories, the largest first", () => {
    const parts = dayParts(
      [
        entry("income", "2026-12-01", 200, "Phòng"),
        entry("income", "2026-12-01", 500, "Nhà hàng"),
        entry("income", "2026-12-01", 400, "Phòng"),
        entry("expense", "2026-12-01", 900, "Thực phẩm"),
      ],
      "income",
    );
    expect(parts.map((p) => [p.label, p.total])).toEqual([
      ["Phòng", 600],
      ["Nhà hàng", 500],
    ]);
    expect(parts[0].entries.map((e) => e.amount)).toEqual([400, 200]);
  });
});
