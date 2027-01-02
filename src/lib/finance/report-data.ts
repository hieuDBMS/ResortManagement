import "server-only";

import { occasionalSources } from "@/lib/finance/analysis";
import { BOOKS, type FinanceBook } from "@/lib/finance/books";
import { getEntries } from "@/lib/finance/data";
import { bookFacts, dayTotals } from "@/lib/finance/day-book";
import { buildInsights, byTone, dayRemarks } from "@/lib/finance/insights";
import { monthPeriod, monthsEndingAt } from "@/lib/finance/period";
import {
  bucketsOf,
  daysBetween,
  isRunning,
  monthsOf,
  type Comparison,
  type ReportRange,
} from "@/lib/finance/range";
import {
  breakdown,
  bucketSeries,
  capitalSpending,
  cumulativeNet,
  inRange,
  monthlySeries,
  monthMatrix,
  topEntries,
  totals,
} from "@/lib/finance/report";

const min = (a: string, b: string) => (a < b ? a : b);
const max = (a: string, b: string) => (a > b ? a : b);

/**
 * Every number of the finance report (screen and Excel file), worked out from
 * one read of finance_entries, so the parts of the report cannot disagree.
 */
export async function loadFinanceReport(
  book: FinanceBook,
  range: ReportRange,
  comparison: Comparison,
  today: string,
) {
  // Months that have not come yet are left out of the 12-month trend.
  const lastDay = range.from <= today ? min(range.to, today) : range.to;
  const trendMonths = monthsEndingAt(monthPeriod(lastDay.slice(0, 7)), 12);
  const first = min(
    trendMonths[0].from,
    min(range.from, comparison?.from ?? range.from),
  );
  const loaded = await getEntries(book, `${first.slice(0, 7)}-01`, range.to);
  if (loaded.error !== null) {
    return { data: null, error: loaded.error } as const;
  }

  const all = loaded.data;
  const entries = inRange(all, range.from, range.to);
  // Entries dated after today count in the totals, as in the lists, but not
  // in the comparison: the other period is cut at the same day.
  const toDate = isRunning(range, today)
    ? inRange(entries, range.from, today)
    : entries;
  const previous = comparison
    ? inRange(all, comparison.from, comparison.to)
    : [];
  const sides = comparison && { current: toDate, previous };
  const current = totals(entries);
  const compared = comparison && {
    current: totals(toDate),
    previous: totals(previous),
    label: comparison.label,
  };

  const { unit, buckets } = bucketsOf(range);
  const income = breakdown(entries, "income", (e) => e.category, sides);
  const expense = breakdown(entries, "expense", (e) => e.category, sides);

  // Entries dated ahead have their days in the book, but no part in the averages.
  const days = dayTotals(
    entries,
    range.from,
    max(lastDay, entries.at(-1)?.entry_date ?? lastDay),
  );
  const pastDays = days.filter((day) => day.date <= lastDay);
  // Judged over the whole year that was read, whatever period is on screen.
  const occasional = occasionalSources(all, lastDay);
  const steadyDays = dayTotals(
    entries.filter((e) => e.kind === "income" && !occasional.has(e.category)),
    range.from,
    lastDay,
  );

  // One month alone, or less, makes a poor table: show the half year it ends.
  const short = ["day", "week", "month"].includes(range.kind);
  const matrixMonths = short
    ? monthsEndingAt(monthPeriod(lastDay.slice(0, 7)), 6)
    : monthsOf({
        from: range.from,
        // Keep a future month only when something is recorded in it.
        to: max(lastDay, entries.at(-1)?.entry_date ?? lastDay),
      });

  return {
    data: {
      /** Whose money it is (FR-F29). */
      book,
      entries,
      /** The days compared, on both sides; null without a comparison. */
      sides,
      /** Last day with figures: today while the period is running. */
      lastDay,
      current,
      capital: capitalSpending(entries),
      compared,
      /** Number of entries dated after today. */
      later: entries.length - toDate.length,
      averageIncome: totals(toDate).income / daysBetween(range.from, lastDay),
      /** Every day of the period so far, oldest first (FR-D09). */
      days,
      /** The days that have gone by, for averages. */
      pastDays,
      dayFacts: bookFacts(pastDays),
      /**
       * The same days without income that comes now and then (FR-F24), for what a weekday
       * brings in; and the sources left out, the largest first.
       */
      steadyDays,
      leftOut: income.flatMap(({ label, value }) =>
        value > 0 && occasional.has(label) ? [label] : [],
      ),
      unit,
      /** The dates of each column of `series`. */
      buckets,
      series: bucketSeries(entries, buckets),
      /** The part of `series` that has begun: the rest is empty, not zero. */
      begun: buckets.filter((b) => b.from <= lastDay).length,
      cumulative: {
        from: range.from,
        current: cumulativeNet(entries, range.from, lastDay),
        previous: comparison
          ? cumulativeNet(previous, comparison.from, comparison.to)
          : null,
      },
      trend: monthlySeries(all, trendMonths),
      /** All of the month that `lastDay` is in, up to the end of the period (FR-D17). */
      monthEntries: inRange(
        all,
        trendMonths.at(-1)!.from,
        min(trendMonths.at(-1)!.to, range.to),
      ),
      trendMonths: trendMonths.map(({ short, from, to }) => ({
        label: short,
        from,
        to,
      })),
      /** Every source over the same twelve months (FR-F24), the largest first. */
      sourceMonths: monthMatrix(all, trendMonths).income,
      incomeBy: {
        category: income,
        method: breakdown(entries, "income", (e) => e.payment_method, sides),
      },
      expenseBy: {
        category: expense,
        department: breakdown(entries, "expense", (e) => e.department, sides),
        /** Where no funds are: how much the boss pays back (FR-F29, FR-F30). */
        payer: BOOKS[book].funds
          ? []
          : breakdown(entries, "expense", (e) => e.account, sides),
      },
      insights: byTone([
        ...buildInsights({ current, compared, income, expense, occasional }),
        ...dayRemarks(pastDays, entries, today),
      ]),
      top: {
        income: topEntries(entries, "income", 5),
        expense: topEntries(entries, "expense", 5),
      },
      matrix: monthMatrix(short ? all : entries, matrixMonths),
    },
    error: null,
  } as const;
}

export type FinanceReport = NonNullable<
  Awaited<ReturnType<typeof loadFinanceReport>>["data"]
>;
