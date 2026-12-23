import "server-only";

import { getEntries } from "@/lib/finance/data";
import { bookFacts, dayTotals } from "@/lib/finance/day-book";
import { monthsEndingAt, monthPeriod, parsePeriod } from "@/lib/finance/period";
import { addDays } from "@/lib/finance/range";
import {
  inRange,
  monthlySeries,
  sameDaysOf,
  totals,
} from "@/lib/finance/report";

/** Days next to today in the first card of the overview, today included. */
const WEEK_DAYS = 7;
/** What an ordinary day is: the thirty days before today. */
const AVERAGE_DAYS = 30;
const MONTHS = 6;

/**
 * What the overview shows of incomes and expenses (FR-D01 – FR-D03, FR-D11): today
 * beside the days before it, the month so far, and the last six months. All of it
 * comes from one read of finance_entries, so no two cards can disagree.
 */
export async function loadFinanceOverview(today: string) {
  const period = parsePeriod(undefined, today);
  const months = monthsEndingAt(period, MONTHS);
  const loaded = await getEntries(months[0].from, period.to);
  if (loaded.error !== null)
    return { data: null, error: loaded.error } as const;

  const all = loaded.data;
  const month = inRange(all, period.from, period.to);
  const lastMonth = monthPeriod(period.prev);
  // A running month is compared with the same days of the previous month.
  const compareTo = sameDaysOf(lastMonth, Number(today.slice(8, 10)));

  return {
    data: {
      period,
      days: dayTotals(all, addDays(today, 1 - WEEK_DAYS), today),
      /** Of the days before today, so that a morning is not set against itself. */
      average: bookFacts(
        dayTotals(all, addDays(today, -AVERAGE_DAYS), addDays(today, -1)),
      ).average,
      month,
      current: totals(month),
      // The days that `previous` covers: entries dated after today would make
      // a running month look better or worse than it is.
      toDate: totals(inRange(month, period.from, today)),
      previous: totals(inRange(all, compareTo.from, compareTo.to)),
      /** "cùng kỳ T11", as the charts write months: it stands in half a phone. */
      comparePeriod: `cùng kỳ ${lastMonth.short}`,
      months,
      monthly: monthlySeries(all, months),
    },
    error: null,
  } as const;
}
