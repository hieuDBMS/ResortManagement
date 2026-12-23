import { describe, expect, it } from "vitest";

import { cutDays, dayFacts, groupByDay } from "@/lib/finance/day-groups";

const row = (id: string, date: string) => ({ id, date });
const dateOf = (r: { date: string }) => r.date;

describe("rows under one heading per day (FR-F23)", () => {
  const days = groupByDay(
    [
      row("a", "2026-12-20"),
      row("b", "2026-12-22"),
      row("c", "2026-12-20"),
      row("d", "2026-12-21"),
    ],
    dateOf,
  );

  it("puts the latest day first and keeps the order within a day", () => {
    expect(days.map((d) => [d.date, d.rows.map((r) => r.id).join("")])).toEqual(
      [
        ["2026-12-22", "b"],
        ["2026-12-21", "d"],
        ["2026-12-20", "ac"],
      ],
    );
  });

  const cut = (open: string[], limit: number) =>
    cutDays(days, (date) => open.includes(date), limit).map(
      (d) => `${d.date.slice(8)}:${d.shown.map((r) => r.id).join("")}`,
    );

  it("shows only the heading of a folded day", () => {
    expect(cut(["2026-12-22"], 50)).toEqual(["22:b", "21:", "20:"]);
  });

  it("ends where the first rows end, never in the middle of nowhere (NFR-08)", () => {
    const all = ["2026-12-20", "2026-12-21", "2026-12-22"];
    expect(cut(all, 3)).toEqual(["22:b", "21:d", "20:a"]);
    expect(cut(all, 2)).toEqual(["22:b", "21:d"]);
    // A folded day after the last row still has its heading.
    expect(cut(["2026-12-22"], 1)).toEqual(["22:b", "21:", "20:"]);
  });
});

describe("dayFacts", () => {
  const december = { from: "2026-12-01", to: "2026-12-31" };
  const rows = [
    { date: "2026-12-02", amount: 900 },
    { date: "2026-12-04", amount: 300 },
    { date: "2026-12-04", amount: 100 },
  ];

  it("divides by the days that have gone by, quiet days included", () => {
    expect(dayFacts(rows, december, "2026-12-04")).toEqual({
      today: 400,
      average: 325,
      best: { date: "2026-12-02", amount: 900 },
    });
  });

  it("leaves out what is dated after today", () => {
    expect(dayFacts(rows, december, "2026-12-03")).toEqual({
      today: 0,
      average: 300,
      best: { date: "2026-12-02", amount: 900 },
    });
  });

  it("has no today in a month that is over, and nothing in one to come", () => {
    expect(dayFacts(rows, december, "2027-01-15")).toMatchObject({
      today: null,
      average: 1300 / 31,
    });
    expect(dayFacts(rows, december, "2026-11-15")).toEqual({
      today: null,
      average: 0,
      best: null,
    });
  });
});
