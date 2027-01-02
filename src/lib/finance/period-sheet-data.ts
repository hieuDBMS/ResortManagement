import "server-only";

import {
  getBalances,
  getEntries,
  getExpensesBetween,
  getSoldItems,
} from "@/lib/finance/data";
import { BOOKS, type FinanceBook } from "@/lib/finance/books";
import { fundsOf } from "@/lib/finance/funds";
import { periodSheet } from "@/lib/finance/period-sheet";
import {
  addDays,
  daysBetween,
  isSheetPeriod,
  type Comparison,
  type ReportRange,
} from "@/lib/finance/range";
import { loadFinanceReport } from "@/lib/finance/report-data";
import { loadTarget } from "@/lib/finance/target-data";
import { getStock, getStockMoves, getStockReport } from "@/lib/inventory/data";
import { periodStock, type PeriodStock } from "@/lib/inventory/report";
import { getPhotos } from "@/lib/receipts/data";

/** Entries can be dated ahead; none is earlier or later than these. */
const FIRST_DAY = "2000-01-01";
const LAST_DAY = "2099-12-31";
const NO_STOCK: PeriodStock = { start: null, days: [], lines: [] };
const NO_FUNDS = { data: [], error: null };

/**
 * What the Excel file and the page for paper are made of. A part that could not be read
 * fails the whole: a report with something missing would look complete.
 */
export async function loadReportParts(
  book: FinanceBook,
  range: ReportRange,
  comparison: Comparison,
  today: string,
  /** The reader may see what people are paid: `can(role, "readPeople")`. */
  withPay: boolean,
) {
  const { from, to } = range;
  const ofDays = isSheetPeriod(range);
  const withStock = ofDays && BOOKS[book].stock;
  const reading = loadFinanceReport(book, range, comparison, today);
  const [
    report,
    target,
    expenses,
    sold,
    balances,
    ofIncomes,
    ofExpenses,
    later,
    moved,
    before,
    moves,
    stock,
  ] = await Promise.all([
    reading,
    withPay
      ? reading.then(({ data }) => data && loadTarget(data, range, today))
      : null,
    getExpensesBetween(book, from, to),
    getSoldItems(book, from, to),
    BOOKS[book].funds ? getBalances() : NO_FUNDS,
    getPhotos("income", from, to),
    getPhotos("expense", from, to),
    ofDays ? getEntries(book, addDays(to, 1), LAST_DAY) : null,
    withStock ? getStockReport(from, to, null) : null,
    withStock ? getStockReport(FIRST_DAY, to, null) : null,
    withStock ? getStockMoves(from, to) : null,
    withStock ? getStock() : null,
  ]);
  const error =
    report.error ??
    target?.error ??
    expenses.error ??
    sold.error ??
    balances.error ??
    ofIncomes.error ??
    ofExpenses.error ??
    later?.error ??
    moved?.error ??
    before?.error ??
    moves?.error ??
    stock?.error;
  if (error) return { data: null, error } as const;

  const photos = { ...ofIncomes.data, ...ofExpenses.data };
  const parts = {
    report: report.data!,
    expenses: expenses.data!,
    sold: sold.data!,
    balances: balances.data!,
    photos,
    target: target?.data ?? null,
  };
  return {
    data: {
      ...parts,
      sheet: later
        ? periodSheet({
            range,
            ...parts,
            funds: fundsOf(parts.balances, parts.report.entries, later.data!),
            stock: withStock
              ? periodStock({
                  rows: moved!.data!.rows,
                  before: before!.data!.rows,
                  items: stock!.data!.items,
                  ...moves!.data!,
                  days: Array.from({ length: daysBetween(from, to) }, (_, i) =>
                    addDays(from, i),
                  ),
                  today,
                })
              : NO_STOCK,
          })
        : null,
    },
    error: null,
  } as const;
}
