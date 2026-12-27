import "server-only";

import {
  getBalances,
  getEntries,
  getExpensesBetween,
  getSoldItems,
} from "@/lib/finance/data";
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
import { getStock, getStockMoves, getStockReport } from "@/lib/inventory/data";
import { periodStock } from "@/lib/inventory/report";
import { getPhotos } from "@/lib/receipts/data";

/** Entries can be dated ahead; none is earlier or later than these. */
const FIRST_DAY = "2000-01-01";
const LAST_DAY = "2099-12-31";

/**
 * What the Excel file and the page for paper are made of. A part that could not be read
 * fails the whole: a report with something missing would look complete.
 */
export async function loadReportParts(
  range: ReportRange,
  comparison: Comparison,
  today: string,
) {
  const { from, to } = range;
  const ofDays = isSheetPeriod(range);
  const [
    report,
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
    loadFinanceReport(range, comparison, today),
    getExpensesBetween(from, to),
    getSoldItems(from, to),
    getBalances(),
    getPhotos("income", from, to),
    getPhotos("expense", from, to),
    ofDays ? getEntries(addDays(to, 1), LAST_DAY) : null,
    ofDays ? getStockReport(from, to, null) : null,
    ofDays ? getStockReport(FIRST_DAY, to, null) : null,
    ofDays ? getStockMoves(from, to) : null,
    ofDays ? getStock() : null,
  ]);
  const error =
    report.error ??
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
  };
  return {
    data: {
      ...parts,
      sheet: later
        ? periodSheet({
            range,
            ...parts,
            funds: fundsOf(parts.balances, parts.report.entries, later.data!),
            stock: periodStock({
              rows: moved!.data!.rows,
              before: before!.data!.rows,
              items: stock!.data!.items,
              ...moves!.data!,
              days: Array.from({ length: daysBetween(from, to) }, (_, i) =>
                addDays(from, i),
              ),
              today,
            }),
          })
        : null,
    },
    error: null,
  } as const;
}
