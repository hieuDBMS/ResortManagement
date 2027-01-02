import "server-only";

import { getSheets } from "@/lib/attendance/data";
import { payDue } from "@/lib/attendance/pay-due";
import { monthPeriod } from "@/lib/finance/period";
import type { ReportRange } from "@/lib/finance/range";
import type { FinanceReport } from "@/lib/finance/report-data";
import { revenueTarget, targetMonths } from "@/lib/finance/target";

/**
 * The revenue target of a report (FR-D17), from the pay of its months. Only for who may read
 * the pay (`readPeople`): to others the database gives no attendance, which would look like
 * nothing to pay. Null data: no target can be worked out.
 */
export async function loadTarget(
  report: FinanceReport,
  range: ReportRange,
  today: string,
) {
  const months = targetMonths(range, today, report);
  if (months.length === 0) return { data: null, error: null } as const;
  // A month that is not over is judged by the one before.
  const open = months.find((key) => monthPeriod(key).to >= today);
  const read = open ? [monthPeriod(open).prev, ...months] : months;
  const sheets = await getSheets([...new Set(read)].sort(), today);
  if (sheets.error !== null) {
    return { data: null, error: sheets.error } as const;
  }
  const byMonth = new Map(sheets.data.map((sheet) => [sheet.month, sheet]));
  const pay = months.flatMap(
    (key) =>
      payDue(
        byMonth.get(key)!,
        byMonth.get(monthPeriod(key).prev) ?? null,
        report.book,
      ) ?? [],
  );
  return {
    data: revenueTarget({ range, today, report, pay }),
    error: null,
  } as const;
}
