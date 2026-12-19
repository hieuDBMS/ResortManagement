import type { NextRequest } from "next/server";
import writeXlsxFile from "write-excel-file/node";

import { getCurrentUser } from "@/lib/auth";
import { getBalances, getExpensesBetween } from "@/lib/finance/data";
import { readRange } from "@/lib/finance/read-period";
import { loadFinanceReport } from "@/lib/finance/report-data";
import { reportSheets } from "@/lib/finance/workbook";
import { chartFeature } from "@/lib/finance/workbook-chart";
import { sheetXmlFeature } from "@/lib/finance/workbook-sheet-xml";

/**
 * The report as an Excel file, for the same query string as the screen. A
 * route handler has no layout around it, so it checks the user itself; row
 * level security guards the data as everywhere else.
 */
export async function GET(request: NextRequest) {
  await getCurrentUser();
  const { range, comparison, today } = await readRange(
    Promise.resolve(Object.fromEntries(request.nextUrl.searchParams)),
  );
  const [report, expenses, balances] = await Promise.all([
    loadFinanceReport(range, comparison, today),
    getExpensesBetween(range.from, range.to),
    getBalances(),
  ]);
  // A file with a part missing would look complete: none is better.
  if (report.error !== null || expenses.error !== null || balances.error) {
    return new Response(report.error ?? expenses.error ?? balances.error, {
      status: 503,
    });
  }
  const file = await writeXlsxFile(
    reportSheets({
      range,
      comparison,
      today,
      report: report.data,
      expenses: expenses.data,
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
