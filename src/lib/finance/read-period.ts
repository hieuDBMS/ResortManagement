import "server-only";

import { getToday } from "@/lib/finance/data";
import { parsePeriod } from "@/lib/finance/period";

/** Search params of a finance screen: `?month=YYYY-MM`. */
export type MonthSearchParams = Promise<
  Record<string, string | string[] | undefined>
>;

/** The month a finance screen shows, and today's business date. */
export async function readPeriod(searchParams: MonthSearchParams) {
  const [{ month }, today] = await Promise.all([searchParams, getToday()]);
  return { period: parsePeriod(month, today), today };
}
