import "server-only";

import type { NextRequest } from "next/server";
import writeXlsxFile from "write-excel-file/node";

import { getCurrentUser } from "@/lib/auth";
import { BOOKS, type FinanceBook } from "@/lib/finance/books";
import { getExpensesBetween, getSoldTotals } from "@/lib/finance/data";
import { loadReportParts } from "@/lib/finance/period-sheet-data";
import { isRunning } from "@/lib/finance/range";
import { readRange } from "@/lib/finance/read-period";
import { reportSheets } from "@/lib/finance/workbook";
import { chartFeature } from "@/lib/finance/workbook-chart";
import { linksFeature } from "@/lib/finance/workbook-links";
import { sheetXmlFeature } from "@/lib/finance/workbook-sheet-xml";
import { can } from "@/lib/permissions";
import { billPath } from "@/lib/receipts/types";

/**
 * The report of a book as an Excel file, for the same query string as its screen. A
 * route handler has no layout around it, so it checks the user itself; row
 * level security guards the data as everywhere else.
 */
export async function exportReport(book: FinanceBook, request: NextRequest) {
  const user = await getCurrentUser();
  if (!can(user.role, "readFinance")) {
    return new Response(null, { status: 403 });
  }
  const { range, comparison, today } = await readRange(
    Promise.resolve(Object.fromEntries(request.nextUrl.searchParams)),
  );
  const [parts, earlier, soldNow, soldBefore] = await Promise.all([
    loadReportParts(
      book,
      range,
      comparison,
      today,
      can(user.role, "readPeople"),
    ),
    comparison
      ? getExpensesBetween(book, comparison.from, comparison.to)
      : null,
    // Up to today, as the days it is compared with.
    getSoldTotals(book, range.from, isRunning(range, today) ? today : range.to),
    comparison ? getSoldTotals(book, comparison.from, comparison.to) : null,
  ]);
  // A file with a part missing would look complete: none is better.
  const failed =
    parts.error ?? earlier?.error ?? soldNow.error ?? soldBefore?.error;
  if (parts.error !== null || failed) {
    return new Response(failed, { status: 503 });
  }
  const file = await writeXlsxFile(
    reportSheets({
      range,
      comparison,
      today,
      ...parts.data,
      earlier: earlier?.data ?? null,
      soldTotals: { now: soldNow.data!, before: soldBefore?.data ?? null },
      billUrl: (id) => new URL(billPath(id), request.nextUrl.origin).href,
    }),
    {
      features: [chartFeature, linksFeature, sheetXmlFeature],
      fontFamily: "Arial",
      fontSize: 10,
    },
  ).toBuffer();
  const name = range.query.replace(/^\w+=/, "").replace(/&to=/, "_");
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${BOOKS[book].file}_${name}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
