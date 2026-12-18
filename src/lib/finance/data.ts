import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { FINANCE_TAG, NOT_KEPT, SCREEN_LIFE } from "@/lib/cache";
import { monthPeriod, todayInResort } from "@/lib/finance/period";
import {
  listExpenses,
  listIncomes,
  loadBalances,
  loadCatalogs,
  loadEntries,
  type Loaded,
} from "@/lib/finance/queries";
import { createClient } from "@/lib/supabase/server";

/**
 * What the finance screens read. Call these from any component that needs the
 * data: the same call twice in one request runs one query, so there is no need
 * to pass results around. Start independent reads together (Promise.all).
 *
 * To add a read: write the query in `queries.ts`, then wrap it here with the
 * same lines. FINANCE_TAG makes it refresh after every save and delete.
 */

const lifeOf = (result: Loaded<unknown>) =>
  result.error === null ? SCREEN_LIFE : NOT_KEPT;

/** Today's business date; cached because the clock may not be read in a prefetch. */
export async function getToday(): Promise<string> {
  "use cache: private";
  cacheLife(SCREEN_LIFE);
  return todayInResort();
}

export async function getCatalogs() {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await loadCatalogs(await createClient());
  cacheLife(lifeOf(result));
  return result;
}

/** Incomes of one month, `month` as "2026-12". */
export async function getIncomes(month: string) {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await listIncomes(await createClient(), monthPeriod(month));
  cacheLife(lifeOf(result));
  return result;
}

/** Expenses of one month, `month` as "2026-12". */
export async function getExpenses(month: string) {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await listExpenses(await createClient(), {
    period: monthPeriod(month),
  });
  cacheLife(lifeOf(result));
  return result;
}

/** Expenses written down but not paid yet, of every month. */
export async function getUnpaidExpenses() {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await listExpenses(await createClient(), { status: "draft" });
  cacheLife(lifeOf(result));
  return result;
}

export async function getEntries(from: string, to: string) {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await loadEntries(await createClient(), from, to);
  cacheLife(lifeOf(result));
  return result;
}

export async function getBalances() {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await loadBalances(await createClient());
  cacheLife(lifeOf(result));
  return result;
}
