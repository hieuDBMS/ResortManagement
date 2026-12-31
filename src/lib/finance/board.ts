import { dayMonth, dayName, WEEKDAYS, weekdayOf } from "@/lib/calendar";
import { daysIn, sumOfDays } from "@/lib/finance/department-book";
import {
  addDays,
  comparisonOf,
  isRunning,
  rangeAt,
  type ReportRange,
} from "@/lib/finance/range";

/**
 * The periods that the overview is chosen from (FR-D16): the last days, weeks or months, each
 * with what it brought in and cost. They are worked out in the browser from the days that came
 * with the page, so that choosing one shows it at once.
 */

export const BOARD_KINDS = [
  { kind: "day", name: "Ngày" },
  { kind: "week", name: "Tuần" },
  { kind: "month", name: "Tháng" },
] as const;
export type BoardKind = (typeof BOARD_KINDS)[number]["kind"];

/** Side by side on a phone. The months are those that `loadFinanceOverview()` reads. */
const SHOWN: Record<BoardKind, number> = { day: 7, week: 6, month: 6 };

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

const nameOf = ({ kind, from, to, label }: ReportRange, today: string) =>
  kind === "day"
    ? `${dayName(from, today)}, ${dayMonth(from)}`
    : kind === "week"
      ? `Tuần ${dayMonth(from)}\u00a0–\u00a0${dayMonth(to)}`
      : label;

const shortOf = ({ kind, from }: ReportRange, today: string) =>
  kind === "month"
    ? `T${Number(from.slice(5, 7))}`
    : kind === "week"
      ? dayMonth(from)
      : from === today
        ? "Nay"
        : WEEKDAYS[weekdayOf(from)];

/** The oldest first; the last one is the period that today is in. */
export function boardPeriods(
  kind: BoardKind,
  days: Amounts[],
  today: string,
): BoardPeriod[] {
  const ranges = [rangeAt(kind, today)];
  while (ranges.length < SHOWN[kind]) {
    ranges.unshift(rangeAt(kind, addDays(ranges[0].from, -1)));
  }
  return ranges.map((range) => ({
    range,
    name: nameOf(range, today),
    short: shortOf(range, today),
    ...sumOfDays(daysIn(days, range)),
  }));
}

/**
 * The place of what is shown until somebody chooses: now, or yesterday while no area has
 * written anything down today, as every morning. All areas have the same periods.
 */
export function firstShown(areas: BoardPeriod[][]): number {
  const now = areas[0].length - 1;
  const filled = (at: number) => areas.some((periods) => periods[at].count > 0);
  return areas[0][now].range.kind === "day" && !filled(now) && filled(now - 1)
    ? now - 1
    : now;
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

/** A week or a month beside the one before it; null for a day, and before the first days. */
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
      range.kind === "month"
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
