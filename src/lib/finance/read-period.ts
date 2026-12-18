import "server-only";

import { getToday } from "@/lib/finance/data";
import { parsePeriod } from "@/lib/finance/period";
import { comparisonOf, parseCompare, parseRange } from "@/lib/finance/range";

/** Search params of a finance screen: `?month=YYYY-MM`. */
export type MonthSearchParams = Promise<
  Record<string, string | string[] | undefined>
>;

/** The month a finance screen shows, and today's business date. */
export async function readPeriod(searchParams: MonthSearchParams) {
  const [{ month }, today] = await Promise.all([searchParams, getToday()]);
  return { period: parsePeriod(month, today), today };
}

/** The period the finance report shows, and what it is compared with. */
export async function readRange(searchParams: MonthSearchParams) {
  const [params, today] = await Promise.all([searchParams, getToday()]);
  const range = parseRange(params, today);
  const comparison = comparisonOf(range, parseCompare(params), today);
  return { range, comparison, today };
}
