import type { NextRequest } from "next/server";
import writeXlsxFile from "write-excel-file/node";

import { getCurrentUser } from "@/lib/auth";
import {
  getBalances,
  getExpensesBetween,
  getSoldItems,
  getSoldTotals,
} from "@/lib/finance/data";
import { isRunning } from "@/lib/finance/range";
import { readRange } from "@/lib/finance/read-period";
import { loadFinanceReport } from "@/lib/finance/report-data";
import { reportSheets } from "@/lib/finance/workbook";
import { chartFeature } from "@/lib/finance/workbook-chart";
import { sheetXmlFeature } from "@/lib/finance/workbook-sheet-xml";
import { can } from "@/lib/permissions";

/**
 * The report as an Excel file, for the same query string as the screen. A
 * route handler has no layout around it, so it checks the user itself; row
 * level security guards the data as everywhere else.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!can(user.role, "readFinance")) {
    return new Response(null, { status: 403 });
  }
  const { range, comparison, today } = await readRange(
    Promise.resolve(Object.fromEntries(request.nextUrl.searchParams)),
  );
  const [report, expenses, earlier, sold, soldNow, soldBefore, balances] =
    await Promise.all([
      loadFinanceReport(range, comparison, today),
      getExpensesBetween(range.from, range.to),
      comparison ? getExpensesBetween(comparison.from, comparison.to) : null,
      getSoldItems(range.from, range.to),
      // Up to today, as the days it is compared with.
      getSoldTotals(range.from, isRunning(range, today) ? today : range.to),
      comparison ? getSoldTotals(comparison.from, comparison.to) : null,
      getBalances(),
    ]);
  // A file with a part missing would look complete: none is better.
  const failed =
    report.error ??
    expenses.error ??
    earlier?.error ??
    sold.error ??
    soldNow.error ??
    soldBefore?.error ??
    balances.error;
  if (report.error !== null || expenses.error !== null || failed) {
    return new Response(failed, { status: 503 });
  }
  const file = await writeXlsxFile(
    reportSheets({
      range,
      comparison,
      today,
      report: report.data,
      expenses: expenses.data,
      earlier: earlier?.data ?? null,
      sold: sold.data!,
      soldTotals: { now: soldNow.data!, before: soldBefore?.data ?? null },
      balances: balances.data!,
    }),
    {
      features: [chartFeature, sheetXmlFeature],
      fontFamily: "Arial",
      fontSize: 10,
    },
  ).toBuffer();
  const name = range.query.replace(/^\w+=/, "").replace(/&to=/, "_");
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="bao-cao-thu-chi_${name}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
