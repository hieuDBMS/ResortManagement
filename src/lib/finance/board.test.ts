import { describe, expect, it } from "vitest";

import {
  boardPeriods,
  boardRanges,
  boardWindow,
  comparedWith,
  namedFrom,
  openingAt,
  periodName,
} from "@/lib/finance/board";
import {
  customRange,
  parseRange,
  rangeAt,
  type RangeKind,
} from "@/lib/finance/range";

const day = (date: string, income: number, expense = 0, count = 1) => ({
  date,
  income,
  expense,
  count,
});
const TODAY = "2026-12-30"; // A Wednesday.
const LOADED = { from: "2026-07-01", to: "2027-01-03" };
/** Those that the overview opens with. */
const periods = (kind: RangeKind, days = [day(TODAY, 1)], today = TODAY) => {
  const now = rangeAt(kind, today);
  return boardPeriods(
    boardRanges(now, today, boardWindow(now, today))!,
    days,
    today,
  );
};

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

describe("any period, however old (FR-D16)", () => {
  const range = (query: string) =>
    parseRange(Object.fromEntries(new URLSearchParams(query)), TODAY);
  const names = (query: string, held?: string, loaded = LOADED) =>
    boardRanges(range(query), TODAY, loaded, held ? range(held) : null)?.map(
      (one) => one.query.split("=")[1],
    );

  it("leaves the columns where they are while the period is one of them", () => {
    expect(names("date=2026-12-26")?.at(-1)).toBe("2026-12-30");
    // An older day ends them, and the days before it can be tapped then.
    expect(names("date=2026-10-20")?.at(-1)).toBe("2026-10-20");
    expect(names("date=2026-10-17", "date=2026-10-20")?.at(-1)).toBe(
      "2026-10-20",
    );
    expect(names("date=2026-12-26", "date=2026-12-26")?.at(-1)).toBe(
      "2026-12-30",
    );
  });

  it("knows what the page does not have", () => {
    expect(names("month=2026-06")).toBeUndefined();
    // July is there, the weeks before it are not.
    expect(names("week=2026-07-06")).toBeUndefined();
    expect(names("quarter=2026-Q4")).toBeUndefined();
    expect(names("year=2026")).toBeUndefined();
    expect(names("from=2026-11-01&to=2026-11-20")).toEqual(["2026-11-01&to"]);
  });

  it.each([
    // The last six months do for all of these, also for the week into January.
    ["month=2026-12", "2026-07-01", "2027-01-03", "2026-12"],
    ["month=2026-07", "2026-07-01", "2027-01-03", "2026-12"],
    ["date=2026-09-09", "2026-07-01", "2027-01-03", "2026-12"],
    ["week=2026-12-28", "2026-07-01", "2027-01-03", "2026-12"],
    ["from=2026-11-01&to=2026-11-20", "2026-07-01", "2027-01-03", "2026-12"],
    // As many before as after, but none that have not come.
    ["month=2025-03", "2024-10-01", "2025-08-31", "2025-03"],
    ["month=2026-06", "2026-01-01", "2026-11-30", "2026-06"],
    ["date=2026-07-02", "2026-02-01", "2026-11-30", "2026-07"],
    // Four quarters, two years; older ones end with the one asked for.
    ["quarter=2026-Q2", "2026-01-01", "2026-12-31", "2026-06"],
    ["quarter=2025-Q4", "2025-01-01", "2025-12-31", "2025-12"],
    ["year=2026", "2025-01-01", "2026-12-31", "2026-12"],
    ["year=2023", "2022-01-01", "2023-12-31", "2023-12"],
    // As many days before them, to compare with.
    ["from=2026-02-01&to=2026-12-15", "2025-03-20", "2026-12-15", "2026-12"],
  ])("reads the days that %s needs", (query, from, to, lastMonth) => {
    const asked = range(query);
    const { months, ...window } = boardWindow(asked, TODAY);
    expect(window).toEqual({ from, to });
    expect(months).toHaveLength(asked.kind === "year" ? 12 : 6);
    expect(months.at(-1)!.key).toBe(lastMonth);
    // Whatever is asked for can be shown, with its chart.
    expect(boardRanges(asked, TODAY, window)).not.toBeNull();
    expect(months[0].from >= window.from).toBe(true);
  });

  it("keeps the columns when an older month among them is tapped", () => {
    const march = range("month=2025-03");
    const november = range("month=2024-11");
    const window = boardWindow(november, TODAY);
    expect(boardRanges(november, TODAY, window, march)?.at(-1)).toEqual(march);
  });

  it("names what was bought since last month, and in the older period on screen", () => {
    expect(namedFrom(range("month=2026-12"), TODAY)).toBe("2026-11-01");
    expect(namedFrom(range("date=2026-09-20"), TODAY)).toBe("2026-09-01");
    // Of a long one the last two months: the names are most of the page.
    expect(namedFrom(range("year=2026"), TODAY)).toBe("2026-11-01");
    expect(namedFrom(range("year=2025"), TODAY)).toBe("2025-11-01");
  });

  it("says the year of what is long ago", () => {
    const name = (query: string) =>
      periodName(range(query), TODAY).replaceAll("\u00a0", " ");
    expect(name("date=2026-12-20")).toBe("Chủ Nhật, 20/12");
    expect(name("date=2025-12-20")).toBe("Thứ Bảy, 20/12/2025");
    expect(name("week=2025-12-15")).toBe("Tuần 15/12 – 21/12/2025");
    expect(name("quarter=2026-Q3")).toBe("Quý 3/2026");
    expect(name("year=2025")).toBe("Năm 2025");
    expect(name("from=2026-12-24&to=2026-12-30")).toBe("24/12 – 30/12");
    expect(
      boardPeriods([range("quarter=2026-Q3"), range("year=2025")], [], TODAY),
    ).toMatchObject([{ short: "Q3/26" }, { short: "2025" }]);
  });
});

describe("another kind of period", () => {
  const open = (
    kind: RangeKind,
    shown = rangeAt("month", TODAY),
    ...areas: ReturnType<typeof day>[][]
  ) => openingAt(kind, shown, TODAY, areas).query;

  it("is yesterday until something is written down today", () => {
    const yesterday = day("2026-12-29", 5);
    const days = (...areas: ReturnType<typeof day>[][]) =>
      open("day", undefined, ...areas);
    expect(days([yesterday])).toBe("date=2026-12-29");
    expect(days([yesterday, day(TODAY, 1)])).toBe("date=2026-12-30");
    expect(days([])).toBe("date=2026-12-30");
    // One day for all areas: today, once one of them wrote something down.
    expect(days([yesterday], [day(TODAY, 0, 9)])).toBe("date=2026-12-30");
    expect(days([], [yesterday])).toBe("date=2026-12-29");
  });

  it("opens at the time that was on screen", () => {
    const march = rangeAt("month", "2026-03-10");
    expect(open("year", march)).toBe("year=2026");
    expect(open("day", march)).toBe("date=2026-03-31");
    expect(open("week", march)).toBe("week=2026-03-30");
    expect(open("month", rangeAt("day", "2025-08-09"))).toBe("month=2025-08");
    expect(open("month", rangeAt("year", TODAY))).toBe("month=2026-12");
  });
});

describe("compared with the period before (FR-D01)", () => {
  const compare = (kind: RangeKind, days: ReturnType<typeof day>[], at = -1) =>
    comparedWith(periods(kind, days).at(at)!, days, TODAY, LOADED.from);

  it("sets a year or dates of one's own against as much before", () => {
    const days = [day("2025-05-01", 7), day("2025-12-31", 90), day(TODAY, 8)];
    const [, year] = periods("year", days);
    expect(comparedWith(year, days, TODAY, "2025-01-01")).toMatchObject({
      label: "cùng kỳ năm 2025",
      current: { income: 8 },
      // The last day of it is not over this year.
      previous: { income: 7 },
    });
    const [dates] = boardPeriods(
      [customRange("2026-11-11", "2026-11-20")],
      days,
      TODAY,
    );
    expect(comparedWith(dates, days, TODAY, "2026-07-01")).toMatchObject({
      label: "10 ngày trước đó",
      previous: null,
    });
  });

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
