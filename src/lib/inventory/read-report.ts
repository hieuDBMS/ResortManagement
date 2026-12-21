import "server-only";

import { readPeriod, type MonthSearchParams } from "@/lib/finance/read-period";
import {
  getInventoryCatalogs,
  getStock,
  getStockReport,
} from "@/lib/inventory/data";
import { reportLines } from "@/lib/inventory/report";

/** The stock report of `?month=&warehouse=`, for the screen and its Excel file. */
export async function readStockReport(searchParams: MonthSearchParams) {
  const [{ warehouse: wanted }, { period }, stock, catalogs] =
    await Promise.all([
      searchParams,
      readPeriod(searchParams),
      getStock(),
      getInventoryCatalogs(),
    ]);
  if (stock.error !== null || catalogs.error !== null) {
    return { error: (stock.error ?? catalogs.error)! };
  }
  // An unknown id would give an empty report that looks like a real one.
  const warehouse = catalogs.data.warehouses.find((w) => w.id === wanted);
  const report = await getStockReport(
    period.from,
    period.to,
    warehouse?.id ?? null,
  );
  if (report.error !== null) return { error: report.error };
  return {
    error: null,
    period,
    warehouse,
    warehouses: catalogs.data.warehouses,
    lines: reportLines(report.data.rows, stock.data.items),
    usage: report.data.usage,
  };
}
