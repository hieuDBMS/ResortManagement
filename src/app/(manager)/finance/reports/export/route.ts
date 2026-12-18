import type { NextRequest } from "next/server";
import writeXlsxFile from "write-excel-file/node";

import { getCurrentUser } from "@/lib/auth";
import { readRange } from "@/lib/finance/read-period";
import { loadFinanceReport } from "@/lib/finance/report-data";
import { reportSheets } from "@/lib/finance/workbook";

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
  const report = await loadFinanceReport(range, comparison, today);
  if (report.error !== null) {
    return new Response(report.error, { status: 503 });
  }
  const { matrix, entries } = report.data;
  const file = await writeXlsxFile(
    reportSheets(range.label, matrix, entries),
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
