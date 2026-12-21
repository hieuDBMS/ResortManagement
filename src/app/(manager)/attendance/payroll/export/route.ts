import writeXlsxFile from "write-excel-file/node";

import { getSheet } from "@/lib/attendance/data";
import { payrollOf } from "@/lib/attendance/payroll";
import { payrollSheet } from "@/lib/attendance/payroll-workbook";
import { getCurrentUser } from "@/lib/auth";
import { parsePeriod, todayInResort } from "@/lib/finance/period";
import { sheetXmlFeature } from "@/lib/finance/workbook-sheet-xml";
import { can } from "@/lib/permissions";

/** The payroll of a month as an Excel file (FR-H15). */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!can(user.role, "readPeople")) return new Response(null, { status: 403 });
  const today = todayInResort();
  const month = new URL(request.url).searchParams.get("month") ?? undefined;
  const sheet = await getSheet(parsePeriod(month, today).key, today);
  if (sheet.error !== null) return new Response(sheet.error, { status: 503 });
  const file = await writeXlsxFile([payrollSheet(payrollOf(sheet.data))], {
    fontFamily: "Arial",
    fontSize: 10,
    features: [sheetXmlFeature],
  }).toBuffer();
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="bang-luong_${sheet.data.month}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
