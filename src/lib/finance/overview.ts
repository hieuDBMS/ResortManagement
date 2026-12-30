import "server-only";

import { getEntries } from "@/lib/finance/data";
import { bookFacts, dayTotals } from "@/lib/finance/day-book";
import { monthsEndingAt, parsePeriod } from "@/lib/finance/period";
import { addDays } from "@/lib/finance/range";
import { inRange, monthlySeries } from "@/lib/finance/report";

/** What an ordinary day is: the thirty days before today. */
const AVERAGE_DAYS = 30;
const MONTHS = 6;

/**
 * What the overview shows of incomes and expenses (FR-D01 – FR-D03, FR-D16): the last six
 * months, of which it adds up days, weeks and months, for the resort and for every
 * department. All of it comes from one read of its entries, so no two cards can disagree.
 */
export async function loadFinanceOverview(today: string) {
  const period = parsePeriod(undefined, today);
  const months = monthsEndingAt(period, MONTHS);
  const [loaded, fish] = await Promise.all([
    getEntries("resort", months[0].from, period.to),
    getEntries("fish", months[0].from, period.to),
  ]);
  if (loaded.error !== null)
    return { data: null, error: loaded.error } as const;

  const all = loaded.data;
  return {
    data: {
      period,
      entries: all,
      /**
       * The days of the fish, which have a book of their own (FR-F29): shown beside the
       * departments and in no total. Null when they could not be read.
       */
      fish:
        fish.data &&
        dayTotals(fish.data, months[0].from, period.to).filter(
          ({ count }) => count > 0,
        ),
      /** The first day of them. */
      since: months[0].from,
      /** Of the days before today, so that a morning is not set against itself. */
      average: bookFacts(
        dayTotals(all, addDays(today, -AVERAGE_DAYS), addDays(today, -1)),
      ).average,
      month: inRange(all, period.from, period.to),
      months,
      monthly: monthlySeries(all, months),
    },
    error: null,
  } as const;
}
