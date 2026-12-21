import type { NextRequest } from "next/server";
import writeXlsxFile from "write-excel-file/node";

import { getCurrentUser } from "@/lib/auth";
import { getDocuments } from "@/lib/inventory/data";
import { readStockReport } from "@/lib/inventory/read-report";
import { stockSheets } from "@/lib/inventory/workbook";

/** The stock report as an Excel file, for the query string of the screen. */
export async function GET(request: NextRequest) {
  await getCurrentUser();
  const report = await readStockReport(
    Promise.resolve(Object.fromEntries(request.nextUrl.searchParams)),
  );
  if (report.error !== null) {
    return new Response(report.error, { status: 503 });
  }
  const { period, warehouse, lines } = report;
  const documents = await getDocuments(period.key);
  if (documents.error !== null) {
    return new Response(documents.error, { status: 503 });
  }
  const file = await writeXlsxFile(
    stockSheets({
      title: period.label,
      warehouse: warehouse?.name ?? "Tất cả kho",
      from: period.from,
      to: period.to,
      lines,
      documents: documents.data.filter(
        (doc) =>
          !warehouse ||
          [doc.warehouse_id, doc.to_warehouse_id].includes(warehouse.id),
      ),
    }),
    { fontFamily: "Arial", fontSize: 10 },
  ).toBuffer();
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="nhap-xuat-ton_${period.key}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
