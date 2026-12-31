import { describe, expect, it } from "vitest";

import {
  boardPeriods,
  comparedWith,
  firstShown,
  type BoardKind,
} from "@/lib/finance/board";

const day = (date: string, income: number, expense = 0, count = 1) => ({
  date,
  income,
  expense,
  count,
});
const TODAY = "2026-12-30"; // A Wednesday.
const SINCE = "2026-07-01";
const periods = (kind: BoardKind, days = [day(TODAY, 1)], today = TODAY) =>
  boardPeriods(kind, days, today);

describe("the periods to choose from (FR-D16)", () => {
  it("has the last seven days, today at the end", () => {
    const days = periods("day");
    expect(days.map(({ short }) => short)).toEqual([
      "T5",
      "T6",
      "T7",
      "CN",
      "T2",
      "T3",
      "Nay",
    ]);
    expect(days.slice(-3).map(({ name }) => name)).toEqual([
      "Thứ Hai, 28/12",
      "Hôm qua, 29/12",
      "Hôm nay, 30/12",
    ]);
  });

  it("has six weeks from Monday to Sunday, also over the end of a year", () => {
    const weeks = periods("week");
    expect(weeks.map(({ short }) => short)).toEqual([
      "23/11",
      "30/11",
      "07/12",
      "14/12",
      "21/12",
      "28/12",
    ]);
    expect(weeks[5].name).toBe("Tuần 28/12\u00a0–\u00a003/01");
    expect(weeks[5].range).toMatchObject({
      from: "2026-12-28",
      to: "2027-01-03",
      query: "week=2026-12-28",
    });
  });

  it("has six months, also over the end of a year", () => {
    expect(
      periods("month", [], "2027-02-10").map(({ short }) => short),
    ).toEqual(["T9", "T10", "T11", "T12", "T1", "T2"]);
  });

  it("adds up every day once, from the first to the last of a period", () => {
    const days = [
      day("2026-11-30", 1000, 1),
      day("2026-12-01", 200, 20),
      day("2026-12-01", 30, 3),
      day("2026-12-31", 4, 400),
    ];
    const [november, december] = periods("month", days).slice(-2);
    expect(november).toMatchObject({ income: 1000, expense: 1, count: 1 });
    expect(december).toMatchObject({ income: 234, expense: 423, count: 3 });
  });
});

describe("what is shown first", () => {
  it("is yesterday until something is written down today", () => {
    const yesterday = day("2026-12-29", 5);
    const shown = (...areas: ReturnType<typeof day>[][]) => {
      const lists = areas.map((days) => periods("day", days));
      return lists[0][firstShown(lists)].name;
    };
    expect(shown([yesterday])).toBe("Hôm qua, 29/12");
    expect(shown([yesterday, day(TODAY, 1)])).toBe("Hôm nay, 30/12");
    expect(shown([])).toBe("Hôm nay, 30/12");
    // One day for all areas: today, once one of them wrote something down.
    expect(shown([yesterday], [day(TODAY, 0, 9)])).toBe("Hôm nay, 30/12");
    expect(shown([], [yesterday])).toBe("Hôm qua, 29/12");
  });

  it("is this month, even when it has nothing yet", () => {
    const months = periods("month", [day("2026-12-31", 5)], "2027-01-01");
    expect(months[firstShown([months])].name).toBe("Tháng 1/2027");
  });
});

describe("compared with the period before (FR-D01)", () => {
  const compare = (kind: BoardKind, days: ReturnType<typeof day>[], at = -1) =>
    comparedWith(periods(kind, days).at(at)!, days, TODAY, SINCE);

  it("sets a running month against the same days, without what is dated later", () => {
    expect(
      compare("month", [
        day("2026-11-01", 100, 10),
        day("2026-11-30", 7, 7),
        day("2026-12-05", 300, 30),
        day("2026-12-31", 999, 999),
      ]),
    ).toEqual({
      label: "cùng kỳ tháng 11/2026",
      current: { income: 300, expense: 30, count: 1 },
      previous: { income: 107, expense: 17, count: 2 },
    });
  });

  it("sets a week that began on Monday against Monday to Wednesday before", () => {
    const days = [day("2026-12-23", 10), day("2026-12-24", 99)];
    expect(compare("week", days)).toMatchObject({
      label: "cùng kỳ tuần trước",
      previous: { income: 10 },
    });
    expect(compare("week", [day("2026-12-20", 8), ...days], -2)).toMatchObject({
      label: "tuần trước đó",
      current: { income: 109 },
      previous: { income: 8 },
    });
  });

  it("sets a month that is over against the whole one before", () => {
    expect(compare("month", [day("2026-10-31", 5)], -2)).toMatchObject({
      label: "tháng 10/2026",
      previous: { income: 5 },
    });
  });

  it("says nothing without figures to compare with", () => {
    expect(compare("month", [day(TODAY, 1)])!.previous).toBeNull();
    // June was not loaded: that is not the same as nothing written down.
    expect(compare("month", [day("2026-07-01", 1)], 0)).toBeNull();
    expect(compare("day", [day(TODAY, 1)])).toBeNull();
  });
});
