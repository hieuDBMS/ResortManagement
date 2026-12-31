import "server-only";

import { BOOK_ORDER, type ByBook } from "@/lib/finance/books";
import { getEntries } from "@/lib/finance/data";
import { monthsEndingAt, parsePeriod } from "@/lib/finance/period";
import type { FinanceEntry } from "@/lib/finance/types";

const MONTHS = 6;

/**
 * What the overview shows of incomes and expenses (FR-D01 – FR-D03, FR-D16): the entries of
 * the last six months, area by area. No figure adds up two areas (FR-F29). Every card reads
 * them here, so no two cards can disagree.
 */
export async function loadFinanceOverview(today: string) {
  const period = parsePeriod(undefined, today);
  const months = monthsEndingAt(period, MONTHS);
  const loaded = await Promise.all(
    BOOK_ORDER.map((book) => getEntries(book, months[0].from, period.to)),
  );
  const unread = loaded.find(({ error }) => error !== null);
  if (unread) return { data: null, error: unread.error! } as const;
  return {
    data: {
      period,
      months,
      /** The first day of them. */
      since: months[0].from,
      entries: Object.fromEntries(
        BOOK_ORDER.map((book, i) => [book, loaded[i].data]),
      ) as ByBook<FinanceEntry[]>,
    },
    error: null,
  } as const;
}
