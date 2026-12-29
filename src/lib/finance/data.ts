import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { getCurrentUser } from "@/lib/auth";
import {
  CATALOG_LIFE,
  CATALOG_TAG,
  FINANCE_TAG,
  NOT_KEPT,
  SCREEN_LIFE,
} from "@/lib/cache";
import { hourInResort, monthPeriod, todayInResort } from "@/lib/finance/period";
import {
  listExpenses,
  listIncomes,
  listOwed,
  listSoldItems,
  loadBalances,
  loadCatalogs,
  loadEntries,
  loadSoldTotals,
  type Loaded,
} from "@/lib/finance/queries";
import { createAdminClient } from "@/lib/supabase/admin";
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

/** The hour at the resort, for a greeting; cached for the same reason. */
export async function getHour(): Promise<number> {
  "use cache: private";
  cacheLife(SCREEN_LIFE);
  return hourInResort();
}

/**
 * Categories, departments, payment methods and accounts (names only, no
 * balances), from the server's copy shared by all staff (ADR 0008).
 */
export async function getCatalogs() {
  // The shared copy is read with the secret key: check the caller first.
  // Redirects anyone who is not active staff, as the RLS policies would.
  await getCurrentUser();
  return process.env.SUPABASE_SECRET_KEY
    ? readSharedCatalogs()
    : readOwnCatalogs();
}

/** Never call this without checking the caller: it bypasses RLS. */
async function readSharedCatalogs() {
  "use cache: remote"; // Vercel's function instances do not share memory.
  cacheTag(CATALOG_TAG);
  const result = await loadCatalogs(createAdminClient()!);
  cacheLife(result.error === null ? CATALOG_LIFE : NOT_KEPT);
  return result;
}

/** Without a secret key: read with the user's own session, as before. */
async function readOwnCatalogs() {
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

/** What was sold with each income from `from` to `to` (FR-F25). */
export async function getSoldItems(from: string, to: string) {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await listSoldItems(await createClient(), from, to);
  cacheLife(lifeOf(result));
  return result;
}

/** The same added up by source, item and unit. */
export async function getSoldTotals(from: string, to: string) {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await loadSoldTotals(await createClient(), from, to);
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

/** Expenses dated from `from` to `to`, paid or not, for the Excel file. */
export async function getExpensesBetween(from: string, to: string) {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await listExpenses(await createClient(), {
    period: { from, to },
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

/** What the boss has to pay back, of every month (FR-F30). */
export async function getOwed() {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await listOwed(await createClient());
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
