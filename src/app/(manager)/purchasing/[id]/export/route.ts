import writeXlsxFile from "write-excel-file/node";

import { getCurrentUser } from "@/lib/auth";
import { parseIds } from "@/lib/finance/forms";
import { linksFeature } from "@/lib/finance/workbook-links";
import { sheetXmlFeature } from "@/lib/finance/workbook-sheet-xml";
import { getRequest } from "@/lib/purchasing/data";
import { requestSheets } from "@/lib/purchasing/workbook";

/** One purchase request as an Excel file (FR-P05). */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  await getCurrentUser();
  const [id] = parseIds([(await params).id]) ?? [];
  if (!id) return new Response(null, { status: 404 });
  const request = await getRequest(id);
  if (request.error !== null) {
    return new Response(request.error, { status: 503 });
  }
  if (!request.data) return new Response(null, { status: 404 });
  const file = await writeXlsxFile(requestSheets(request.data), {
    features: [linksFeature, sheetXmlFeature],
    fontFamily: "Arial",
    fontSize: 10,
  }).toBuffer();
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="de-xuat-mua-hang_${request.data.number}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
