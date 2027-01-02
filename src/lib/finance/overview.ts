import "server-only";

import { boardWindow } from "@/lib/finance/board";
import { BOOK_ORDER, type ByBook } from "@/lib/finance/books";
import { getEntries } from "@/lib/finance/data";
import type { ReportRange } from "@/lib/finance/range";
import type { FinanceEntry } from "@/lib/finance/types";

/**
 * What the overview shows of incomes and expenses (FR-D01 – FR-D03, FR-D16): the entries of
 * the last six months, or of those around an older period, area by area. No figure adds up
 * two areas (FR-F29). Every card reads them here, so no two cards can disagree.
 */
export async function loadFinanceOverview(range: ReportRange, today: string) {
  const { from, to, months } = boardWindow(range, today);
  const loaded = await Promise.all(
    BOOK_ORDER.map((book) => getEntries(book, from, to)),
  );
  const unread = loaded.find(({ error }) => error !== null);
  if (unread) return { data: null, error: unread.error! } as const;
  return {
    data: {
      /** The days that were read. */
      loaded: { from, to },
      /** Those of the chart, the latest last. */
      months,
      entries: Object.fromEntries(
        BOOK_ORDER.map((book, i) => [book, loaded[i].data]),
      ) as ByBook<FinanceEntry[]>,
    },
    error: null,
  } as const;
}
