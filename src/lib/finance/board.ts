import { dayMonth, dayName, WEEKDAYS, weekdayOf } from "@/lib/calendar";
import { daysIn, sumOfDays } from "@/lib/finance/department-book";
import { monthPeriod, monthsEndingAt, type Period } from "@/lib/finance/period";
import {
  addDays,
  comparisonOf,
  daysBetween,
  isRunning,
  rangeAt,
  type RangeKind,
  type ReportRange,
} from "@/lib/finance/range";

/**
 * The period that the overview shows (FR-D16): any day, week, month, quarter, year or dates,
 * beside the periods before it. They are added up in the browser from the days that came with
 * the page, so that one of those shows at once; for the others `boardWindow()` says which days
 * the server has to send.
 */

/** One tap away; the others are in the calendar. */
export const BOARD_KINDS = [
  { kind: "day", name: "Ngày" },
  { kind: "week", name: "Tuần" },
  { kind: "month", name: "Tháng" },
  { kind: "year", name: "Năm" },
] as const satisfies Array<{ kind: RangeKind; name: string }>;

/** Side by side on a phone. Two years are as many entries as a page should read. */
const SHOWN: Record<RangeKind, number> = {
  day: 7,
  week: 6,
  month: 6,
  quarter: 4,
  year: 2,
  custom: 1,
};
/** What the page has of every area: the board and the chart of the months. */
const MONTHS = 6;

type Dates = { from: string; to: string };

export type Amounts = {
  date: string;
  income: number;
  expense: number;
  count: number;
};

export type BoardPeriod = {
  range: ReportRange;
  /** "Hôm qua, 29/12", "Tuần 28/12 – 03/01", "Tháng 12/2026": one line on a small phone. */
  name: string;
  /** Under its column: "T3", "28/12", "T12". */
  short: string;
  income: number;
  expense: number;
  /** How many incomes and expenses were written down. */
  count: number;
};

const monthOf = (date: string) => monthPeriod(date.slice(0, 7));
const min = (a: string, b: string) => (a < b ? a : b);
const max = (a: string, b: string) => (a > b ? a : b);

/** From here back a day or a week is named with its year. */
const LONG_AGO = 90;

export function periodName(range: ReportRange, today: string): string {
  const { kind, from, to, label } = range;
  const old = from < addDays(today, -LONG_AGO) || from > addDays(today, 31);
  if (kind === "day") {
    return `${dayName(from, today)}, ${old ? label.replace("Ngày ", "") : dayMonth(from)}`;
  }
  if (kind === "week" && !old) {
    return `Tuần ${dayMonth(from)}\u00a0–\u00a0${dayMonth(to)}`;
  }
  return kind === "custom" && !old && from < to
    ? `${dayMonth(from)}\u00a0–\u00a0${dayMonth(to)}`
    : label;
}

function shortOf({ kind, from, to }: ReportRange, today: string): string {
  const month = Number(from.slice(5, 7));
  if (kind === "year") return from.slice(0, 4);
  if (kind === "quarter") return `Q${Math.ceil(month / 3)}/${from.slice(2, 4)}`;
  if (kind === "month") return `T${month}`;
  if (kind === "week") return dayMonth(from);
  if (kind === "custom") return `${dayMonth(from)} – ${dayMonth(to)}`;
  return from === today ? "Nay" : WEEKDAYS[weekdayOf(from)];
}

/** As many as stand side by side, the oldest first. */
function endingWith(last: ReportRange): ReportRange[] {
  const ranges = [last];
  while (ranges.length < SHOWN[last.kind]) {
    ranges.unshift(rangeAt(last.kind, addDays(ranges[0].from, -1)));
  }
  return ranges;
}

const has = (loaded: Dates, { from, to }: Dates) =>
  from >= loaded.from && to <= loaded.to;

/**
 * The periods beside `range`, with it among them: those up to now, or else those that were on
 * screen already (`held` is the last of them), or else those before it. Null when the page does
 * not have the days of any of these.
 */
export function boardRanges(
  range: ReportRange,
  today: string,
  loaded: Dates,
  held: ReportRange | null = null,
): ReportRange[] | null {
  const last =
    range.kind === "custom"
      ? [range]
      : [
          rangeAt(range.kind, today),
          ...(held?.kind === range.kind ? [held] : []),
          range,
        ];
  return (
    last
      .map(endingWith)
      .find(
        (ranges) =>
          ranges.some(({ query }) => query === range.query) &&
          ranges.every((one) => has(loaded, one)),
      ) ?? null
  );
}

/** Which days the page needs to show `range`, and the months of its chart (FR-D03). */
export function boardWindow(
  range: ReportRange,
  today: string,
): Dates & { months: Period[] } {
  const now = monthOf(today);
  const usual = monthsEndingAt(now, MONTHS);
  const latest = {
    from: usual[0].from,
    // The week of today can end in the next month.
    to: max(now.to, rangeAt("week", today).to),
  };
  // Nearly every choice: the days that are there already. Other dates have no periods beside
  // them, only as many days before.
  const before =
    range.kind === "custom" ? comparisonOf(range, "previous", today) : range;
  if (has(latest, before!) && boardRanges(range, today, latest)) {
    return { ...latest, months: usual };
  }
  const end = monthOf(min(range.to, today));
  const months = monthsEndingAt(end, range.kind === "year" ? 12 : MONTHS);
  const { from, to } = neededFor(range, today, latest.to);
  return { from: min(from, months[0].from), to, months };
}

function neededFor(range: ReportRange, today: string, latest: string): Dates {
  const { kind, from, to } = range;
  if (kind === "custom") {
    return { from: comparisonOf(range, "previous", today)!.from, to };
  }
  if (kind === "quarter" || kind === "year") {
    const now = endingWith(rangeAt(kind, today));
    const ranges = now.some(({ query }) => query === range.query)
      ? now
      : endingWith(range);
    return { from: ranges[0].from, to: ranges.at(-1)!.to };
  }
  // As far on as back: the columns stay where they are when an older one is tapped.
  return {
    from: min(from, monthsEndingAt(monthOf(to), MONTHS)[0].from),
    to: max(monthOf(to).to, min(latest, monthOf(addDays(to, 150)).to)),
  };
}

/** A period longer than this names only what was bought in its last two months. */
const DETAILED_DAYS = 62;

/**
 * The first day whose purchases are named: the month before this one, or further back when an
 * older period is shown. The names are most of what the page weighs.
 */
export function namedFrom(range: ReportRange, today: string): string {
  const before = (date: string) => monthPeriod(monthOf(date).prev).from;
  return min(
    before(today),
    daysBetween(range.from, range.to) > DETAILED_DAYS
      ? before(min(range.to, today))
      : monthOf(range.from).from,
  );
}

/** What each of these periods brought in and cost. */
export const boardPeriods = (
  ranges: ReportRange[],
  days: Amounts[],
  today: string,
): BoardPeriod[] =>
  ranges.map((range) => ({
    range,
    name: periodName(range, today),
    short: shortOf(range, today),
    ...sumOfDays(daysIn(days, range)),
  }));

/**
 * Where another kind of period opens: at the same time as the one on screen. That is now, or
 * yesterday while no area has written anything down today, as every morning.
 */
export function openingAt(
  kind: RangeKind,
  shown: ReportRange,
  today: string,
  areas: Amounts[][],
): ReportRange {
  if (!isRunning(shown, today)) return rangeAt(kind, min(shown.to, today));
  const yesterday = addDays(today, -1);
  const written = (date: string) =>
    areas.some((days) => days.some((day) => day.date === date));
  return rangeAt(
    kind,
    kind === "day" && !written(today) && written(yesterday) ? yesterday : today,
  );
}

type Totals = { income: number; expense: number };
export type BoardComparison = {
  /** "cùng kỳ tháng 11/2026", "tháng 10/2026", "cùng kỳ tuần trước" */
  label: string;
  /** Up to today: what is dated later would make a running month look better or worse. */
  current: Totals;
  /** Null when nothing was written down then. */
  previous: Totals | null;
};

/** A period beside the one before it; null for a day, and before the first days. */
export function comparedWith(
  { range }: BoardPeriod,
  days: Amounts[],
  today: string,
  /** The first day that came with the page. */
  since: string,
): BoardComparison | null {
  if (range.kind === "day") return null;
  const before = comparisonOf(range, "previous", today);
  if (!before || before.from < since) return null;
  const previous = sumOfDays(daysIn(days, before));
  const running = isRunning(range, today);
  return {
    label:
      range.kind !== "week"
        ? before.label
        : running
          ? "cùng kỳ tuần trước"
          : "tuần trước đó",
    current: sumOfDays(
      daysIn(days, {
        from: range.from,
        to: running ? today : range.to,
      }),
    ),
    previous: previous.count > 0 ? previous : null,
  };
}
