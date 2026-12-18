import "server-only";

import { getEntries } from "@/lib/finance/data";
import { monthsEndingAt, monthPeriod, type Period } from "@/lib/finance/period";
import {
  dailySeries,
  inRange,
  monthlySeries,
  sameDaysOf,
  totals,
} from "@/lib/finance/report";

/**
 * Everything the report and the dashboard show about one month, from one
 * read of finance_entries (6 months back), so both screens agree.
 */
export async function loadFinanceOverview(period: Period, today: string) {
  const months = monthsEndingAt(period, 6);
  const loaded = await getEntries(months[0].from, period.to);
  if (loaded.error !== null)
    return { data: null, error: loaded.error } as const;

  const all = loaded.data;
  const month = inRange(all, period.from, period.to);
  const previous = monthPeriod(period.prev);
  // A running month is compared with the same days of the previous month.
  const running = today >= period.from && today <= period.to;
  const compareTo = running
    ? sameDaysOf(previous, Number(today.slice(8, 10)))
    : previous;

  return {
    data: {
      months,
      running,
      month,
      current: totals(month),
      // The days that `previous` covers: entries dated after today would make
      // a running month look better or worse than it is.
      toDate: totals(running ? inRange(month, period.from, today) : month),
      previous: totals(inRange(all, compareTo.from, compareTo.to)),
      comparePeriod: running
        ? `cùng kỳ ${previous.label.toLowerCase()}`
        : previous.label.toLowerCase(),
      daily: dailySeries(month, period),
      monthly: monthlySeries(all, months),
    },
    error: null,
  } as const;
}
