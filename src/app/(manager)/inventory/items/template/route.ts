import writeXlsxFile from "write-excel-file/node";

import { getCurrentUser } from "@/lib/auth";
import { getInventoryCatalogs } from "@/lib/inventory/data";
import { templateSheets } from "@/lib/inventory/import-template";

/** The empty Excel file for adding items and the goods that are there (FR-I14). */
export async function GET() {
  await getCurrentUser();
  const catalogs = await getInventoryCatalogs();
  if (catalogs.error !== null) {
    return new Response(catalogs.error, { status: 503 });
  }
  const file = await writeXlsxFile(
    templateSheets(
      catalogs.data.categories.filter((c) => c.is_active).map((c) => c.name),
    ),
    { fontFamily: "Arial", fontSize: 10 },
  ).toBuffer();
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="mau-nhap-mat-hang.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
