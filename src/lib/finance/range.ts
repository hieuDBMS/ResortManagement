import { dayMonth, WEEKDAY_NAMES, weekdayOf } from "@/lib/calendar";
import {
  isIsoDate,
  monthPeriod,
  monthsEndingAt,
  type Period,
} from "@/lib/finance/period";

/**
 * The period of the finance report: a day, a week, a month, a quarter, a year or any
 * dates, read from the URL (`?date=2026-12-26`, `?week=2026-12-21`, `?month=2026-12`,
 * `?quarter=2026-Q4`, `?year=2026`, `?from=2026-11-01&to=2026-12-15`), and what it is
 * compared with (`&compare=week|yoy|none`; the previous period when left out).
 */

export type RangeKind =
  "day" | "week" | "month" | "quarter" | "year" | "custom";
/** "week" is the same weekday a week earlier, for a day only. */
export type CompareMode = "previous" | "week" | "yoy" | "none";

export type ReportRange = {
  kind: RangeKind;
  /** First and last day, "YYYY-MM-DD", both included. */
  from: string;
  to: string;
  /**
   * "Ngày 26/12/2026", "Tuần 21/12 – 27/12/2026", "Tháng 12/2026", "Quý 4/2026",
   * "Năm 2026", "01/11/2026 – 15/12/2026"
   */
  label: string;
  /** Query string of this period, without the comparison. */
  query: string;
  /** Query strings of the neighbours; as many days before and after custom dates. */
  prev: string;
  next: string;
};

/** What a range is compared with; null when there is no comparison. */
export type Comparison = { from: string; to: string; label: string } | null;

export type RangeParams = Record<string, string | string[] | undefined>;

/** Longest custom period: a leap year. */
const MAX_DAYS = 366;
const DAY_MS = 86_400_000;

const time = (date: string) => Date.parse(`${date}T00:00:00Z`);

export function addDays(date: string, days: number): string {
  return new Date(time(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Days from `from` to `to`, both included. */
export function daysBetween(from: string, to: string): number {
  return Math.round((time(to) - time(from)) / DAY_MS) + 1;
}

/** The same day one year earlier; 29 February becomes the 28th. */
function yearBefore(date: string): string {
  const year = Number(date.slice(0, 4)) - 1;
  const month = monthPeriod(`${year}-${date.slice(5, 7)}`);
  const day = `${month.key}-${date.slice(8, 10)}`;
  return day > month.to ? month.to : day;
}

const longDate = (date: string) => date.split("-").reverse().join("/");

function dayRange(date: string): ReportRange {
  return {
    kind: "day",
    from: date,
    to: date,
    label: `Ngày ${longDate(date)}`,
    query: `date=${date}`,
    prev: `date=${addDays(date, -1)}`,
    next: `date=${addDays(date, 1)}`,
  };
}

/** The Monday of the week that `date` is in. */
export const mondayOf = (date: string): string =>
  addDays(date, -((weekdayOf(date) + 6) % 7));

/** From Monday to Sunday; the address has the Monday. */
function weekRange(date: string): ReportRange {
  const from = mondayOf(date);
  const to = addDays(from, 6);
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return {
    kind: "week",
    from,
    to,
    label: `Tuần ${sameYear ? dayMonth(from) : longDate(from)} – ${longDate(to)}`,
    query: `week=${from}`,
    prev: `week=${addDays(from, -7)}`,
    next: `week=${addDays(from, 7)}`,
  };
}

function monthRange(key: string): ReportRange {
  const month = monthPeriod(key);
  return {
    kind: "month",
    from: month.from,
    to: month.to,
    label: month.label,
    query: `month=${key}`,
    prev: `month=${month.prev}`,
    next: `month=${month.next}`,
  };
}

function quarterRange(year: number, quarter: number): ReportRange {
  const key = (y: number, q: number) => `quarter=${y}-Q${q}`;
  const month = (m: number) =>
    monthPeriod(`${year}-${String(m).padStart(2, "0")}`);
  return {
    kind: "quarter",
    from: month(quarter * 3 - 2).from,
    to: month(quarter * 3).to,
    label: `Quý ${quarter}/${year}`,
    query: key(year, quarter),
    prev: quarter === 1 ? key(year - 1, 4) : key(year, quarter - 1),
    next: quarter === 4 ? key(year + 1, 1) : key(year, quarter + 1),
  };
}

function yearRange(year: number): ReportRange {
  return {
    kind: "year",
    from: `${year}-01-01`,
    to: `${year}-12-31`,
    label: `Năm ${year}`,
    query: `year=${year}`,
    prev: `year=${year - 1}`,
    next: `year=${year + 1}`,
  };
}

/** Any dates: swapped when reversed, shortened when longer than a year. */
export function customRange(a: string, b: string): ReportRange {
  const to = a > b ? a : b;
  const earliest = addDays(to, 1 - MAX_DAYS);
  let from = a > b ? b : a;
  if (from < earliest) from = earliest;
  const days = daysBetween(from, to);
  const query = (shift: number) =>
    `from=${addDays(from, shift)}&to=${addDays(to, shift)}`;
  return {
    kind: "custom",
    from,
    to,
    label: from === to ? longDate(from) : `${longDate(from)} – ${longDate(to)}`,
    query: query(0),
    prev: query(-days),
    next: query(days),
  };
}

/** The day, week, month, quarter or year that `date` is in, or the 30 days up to it. */
export function rangeAt(kind: RangeKind, date: string): ReportRange {
  const year = Number(date.slice(0, 4));
  if (kind === "day") return dayRange(date);
  if (kind === "week") return weekRange(date);
  if (kind === "month") return monthRange(date.slice(0, 7));
  if (kind === "quarter") {
    return quarterRange(year, Math.ceil(Number(date.slice(5, 7)) / 3));
  }
  if (kind === "year") return yearRange(year);
  return customRange(addDays(date, -29), date);
}

const one = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

/** Reads the URL; anything invalid or missing means the month of `today`. */
export function parseRange(params: RangeParams, today: string): ReportRange {
  // Years 2000–2099 only, so date arithmetic always stays in range.
  const isDay = (date: string) => date.startsWith("20") && isIsoDate(date);
  const day = one(params.date) ?? "";
  if (isDay(day)) return dayRange(day);
  const week = one(params.week) ?? "";
  if (isDay(week)) return weekRange(week);
  const month = one(params.month);
  if (month && /^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) {
    return monthRange(month);
  }
  const quarter = one(params.quarter)?.match(/^(20\d{2})-Q([1-4])$/);
  if (quarter) return quarterRange(Number(quarter[1]), Number(quarter[2]));
  const year = one(params.year);
  if (year && /^20\d{2}$/.test(year)) return yearRange(Number(year));
  const from = one(params.from) ?? "";
  const to = one(params.to) ?? "";
  if (isDay(from) && isDay(to)) return customRange(from, to);
  return monthRange(today.slice(0, 7));
}

export function parseCompare(params: RangeParams): CompareMode {
  const value = one(params.compare);
  return value === "week" || value === "yoy" || value === "none"
    ? value
    : "previous";
}

/**
 * What a kind of period can be compared with. A Saturday says little about a Friday, so
 * a day can be set against the same weekday; a year ago is the previous year.
 */
export const compareModesOf = (kind: RangeKind): CompareMode[] =>
  kind === "day"
    ? ["previous", "week", "none"]
    : kind === "year"
      ? ["previous", "none"]
      : ["previous", "yoy", "none"];

/** The parts of the report, one at a time on screen (FR-D09): `?view=ngay`. */
export const REPORT_VIEWS = [
  { id: "tong-quan", name: "Tổng quan" },
  { id: "ngay", name: "Theo ngày" },
  { id: "phan-tich", name: "Phân tích" },
  { id: "thang", name: "Theo tháng" },
] as const;

export type ReportViewId = (typeof REPORT_VIEWS)[number]["id"];

export const parseView = (value: string | null | undefined): ReportViewId =>
  REPORT_VIEWS.find(({ id }) => id === value)?.id ?? "tong-quan";

export const REPORT_PATH = "/finance/reports";
/** The report of a day or a week on paper (FR-D12). */
export const PAPER_PATH = `${REPORT_PATH}/sheet`;

/** Query string of the report; what is the default stays out of it. */
export function reportQuery(
  query: string,
  compare: CompareMode,
  view: ReportViewId = "tong-quan",
): string {
  return [
    query,
    ...(compare === "previous" ? [] : [`compare=${compare}`]),
    ...(view === "tong-quan" ? [] : [`view=${view}`]),
  ].join("&");
}

/** The report of the month of `date`, with that day open (FR-D09). */
export const dayHref = (date: string, compare: CompareMode = "previous") =>
  `${REPORT_PATH}?${reportQuery(`month=${date.slice(0, 7)}`, compare, "ngay")}&day=${date}`;

/** Longest period whose entries go along with the page, to open a day at once. */
const MAX_DAYS_WITH_ENTRIES = 62;

export const opensDays = (range: Pick<ReportRange, "from" | "to">): boolean =>
  daysBetween(range.from, range.to) <= MAX_DAYS_WITH_ENTRIES;

/** Whether the period has a report on paper: the funds, every entry, the stock (FR-D12). */
export const isSheetPeriod = (range: Pick<ReportRange, "kind">): boolean =>
  range.kind === "day" || range.kind === "week";

/** True while the period has started but not ended. */
export function isRunning(
  range: Pick<ReportRange, "from" | "to">,
  today: string,
): boolean {
  return today >= range.from && today <= range.to;
}

/**
 * The period to compare with. A running period is compared with the same
 * number of days, so half a month is never set against a whole one.
 */
export function comparisonOf(
  range: ReportRange,
  wanted: CompareMode,
  today: string,
): Comparison {
  // The address can still carry the choice made for another kind of period.
  const mode = compareModesOf(range.kind).includes(wanted)
    ? wanted
    : "previous";
  if (mode === "none") return null;
  if (range.kind === "day") {
    const date = addDays(range.from, mode === "week" ? -7 : -1);
    const label =
      mode === "week"
        ? `${WEEKDAY_NAMES[weekdayOf(date)]} tuần trước`
        : `ngày ${longDate(date)}`;
    return { from: date, to: date, label };
  }
  const running = isRunning(range, today);

  if (range.kind === "custom") {
    const end = running ? today : range.to;
    if (mode === "yoy") {
      return {
        from: yearBefore(range.from),
        to: yearBefore(end),
        label: "cùng kỳ năm trước",
      };
    }
    const days = daysBetween(range.from, range.to);
    const from = addDays(range.from, -days);
    return {
      from,
      to: addDays(from, daysBetween(range.from, end) - 1),
      label: `${days} ngày trước đó`,
    };
  }

  const base = rangeAt(
    range.kind,
    mode === "yoy" ? yearBefore(range.from) : addDays(range.from, -1),
  );
  const label = base.label.toLowerCase();
  if (!running) return { from: base.from, to: base.to, label };

  const sameDay =
    (mode === "yoy" && range.kind !== "week") || range.kind === "year"
      ? yearBefore(today)
      : addDays(base.from, daysBetween(range.from, today) - 1);
  return {
    from: base.from,
    to: sameDay > base.to ? base.to : sameDay,
    label: `cùng kỳ ${label}`,
  };
}

/** Calendar months that the period touches, oldest first. */
export function monthsOf(range: Pick<ReportRange, "from" | "to">): Period[] {
  const index = (date: string) =>
    Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));
  return monthsEndingAt(
    monthPeriod(range.to.slice(0, 7)),
    index(range.to) - index(range.from) + 1,
  );
}

export type Bucket = { label: string; from: string; to: string };

const MAX_DAILY = 62;
const MAX_WEEKLY = 184;

/** The columns of the main chart: days, weeks (from Monday) or months. */
export function bucketsOf(range: Pick<ReportRange, "from" | "to">): {
  unit: "ngày" | "tuần" | "tháng";
  buckets: Bucket[];
} {
  const days = daysBetween(range.from, range.to);

  if (days > MAX_WEEKLY) {
    const months = monthsOf(range);
    const buckets = months.map((month) => ({
      // Over a year end "T12" alone would be ambiguous.
      label:
        months[0].key.slice(0, 4) === month.key.slice(0, 4)
          ? month.short
          : `${month.short}/${month.key.slice(2, 4)}`,
      from: month.from < range.from ? range.from : month.from,
      to: month.to > range.to ? range.to : month.to,
    }));
    return { unit: "tháng", buckets };
  }

  const label = (date: string) =>
    `${Number(date.slice(8, 10))}/${Number(date.slice(5, 7))}`;
  const weekly = days > MAX_DAILY;
  const buckets: Bucket[] = [];
  let from = range.from;
  while (from <= range.to) {
    const weekday = (new Date(time(from)).getUTCDay() + 6) % 7; // Monday = 0
    const end = weekly ? addDays(from, 6 - weekday) : from;
    const to = end > range.to ? range.to : end;
    buckets.push({
      label: from === to ? label(from) : `${label(from)}–${label(to)}`,
      from,
      to,
    });
    from = addDays(to, 1);
  }
  return { unit: weekly ? "tuần" : "ngày", buckets };
}
