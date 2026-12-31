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
import { byPayer, withPayer } from "@/lib/finance/cash-first";
import { BOOKS, type FinanceBook } from "@/lib/finance/books";
import { hourInResort, monthPeriod, todayInResort } from "@/lib/finance/period";
import {
  listBought,
  listExpenses,
  listIncomes,
  listOwed,
  listSoldItems,
  listUnpaid,
  loadCatalogs,
  loadDepartments,
  loadEntries,
  loadFundBook,
  loadSoldTotals,
  type Loaded,
} from "@/lib/finance/queries";
import type { AccountBalance, FinanceEntry } from "@/lib/finance/types";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * What the finance screens read. Call these from any component that needs the
 * data: the same call twice in one request runs one query, so there is no need
 * to pass results around. Start independent reads together (Promise.all).
 *
 * To add a read: write the query in `queries.ts`, then wrap it here with the
 * same lines. FINANCE_TAG makes it refresh after every save and delete.
 *
 * `book` says whose money it is: every area has its own (FR-F29).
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
export async function getCatalogs(book: FinanceBook) {
  // The shared copy is read with the secret key: check the caller first.
  // Redirects anyone who is not active staff, as the RLS policies would.
  await getCurrentUser();
  return process.env.SUPABASE_SECRET_KEY
    ? readSharedCatalogs(book)
    : readOwnCatalogs(book);
}

/** Never call this without checking the caller: it bypasses RLS. */
async function readSharedCatalogs(book: FinanceBook) {
  "use cache: remote"; // Vercel's function instances do not share memory.
  cacheTag(CATALOG_TAG);
  const result = await loadCatalogs(createAdminClient()!, book);
  cacheLife(result.error === null ? CATALOG_LIFE : NOT_KEPT);
  return result;
}

/** Without a secret key: read with the user's own session, as before. */
async function readOwnCatalogs(book: FinanceBook) {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await loadCatalogs(await createClient(), book);
  cacheLife(lifeOf(result));
  return result;
}

/**
 * The departments of every area, each with its book: for people, requests and goods, which
 * have nothing to do with whose money it is.
 */
export async function getDepartments() {
  await getCurrentUser(); // As for `getCatalogs`.
  return process.env.SUPABASE_SECRET_KEY
    ? readSharedDepartments()
    : readOwnDepartments();
}

/** Never call this without checking the caller: it bypasses RLS. */
async function readSharedDepartments() {
  "use cache: remote";
  cacheTag(CATALOG_TAG);
  const result = await loadDepartments(createAdminClient()!);
  cacheLife(result.error === null ? CATALOG_LIFE : NOT_KEPT);
  return result;
}

async function readOwnDepartments() {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await loadDepartments(await createClient());
  cacheLife(lifeOf(result));
  return result;
}

/** Incomes of one month, `month` as "2026-12". */
export async function getIncomes(book: FinanceBook, month: string) {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await listIncomes(
    await createClient(),
    book,
    monthPeriod(month),
  );
  cacheLife(lifeOf(result));
  return result;
}

/** What was sold with each income from `from` to `to` (FR-F25). */
export async function getSoldItems(
  book: FinanceBook,
  from: string,
  to: string,
) {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await listSoldItems(await createClient(), book, from, to);
  cacheLife(lifeOf(result));
  return result;
}

/** The same added up by source, item and unit. */
export async function getSoldTotals(
  book: FinanceBook,
  from: string,
  to: string,
) {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await loadSoldTotals(await createClient(), book, from, to);
  cacheLife(lifeOf(result));
  return result;
}

/** Expenses of one month, `month` as "2026-12", with the fund that really paid. */
export async function getExpenses(book: FinanceBook, month: string) {
  const [expenses, funds] = await Promise.all([
    readExpenses(book, month),
    BOOKS[book].funds ? getFundBook() : null,
  ]);
  if (expenses.error !== null || funds === null) return expenses;
  if (funds.error !== null) return funds;
  return { data: withPayer(expenses.data, funds.data), error: null };
}

async function readExpenses(book: FinanceBook, month: string) {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await listExpenses(await createClient(), book, {
    period: monthPeriod(month),
  });
  cacheLife(lifeOf(result));
  return result;
}

/** Expenses dated from `from` to `to`, paid or not, for the Excel file. */
export async function getExpensesBetween(
  book: FinanceBook,
  from: string,
  to: string,
) {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await listExpenses(await createClient(), book, {
    period: { from, to },
  });
  cacheLife(lifeOf(result));
  return result;
}

/** Expenses written down but not paid yet, of every month. */
export async function getUnpaidExpenses(book: FinanceBook) {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await listExpenses(await createClient(), book, {
    status: "draft",
  });
  cacheLife(lifeOf(result));
  return result;
}

/** The same of every area at once, for the overview. */
export async function getUnpaid() {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await listUnpaid(await createClient());
  cacheLife(lifeOf(result));
  return result;
}

/** The items of the paid expenses from `from` to `to`, of every area, by their ids. */
export async function getBought(from: string, to: string) {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await listBought(await createClient(), from, to);
  cacheLife(lifeOf(result));
  return result;
}

/** What the boss has to pay back, of every month and area (FR-F30). */
export async function getOwed() {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await listOwed(await createClient());
  cacheLife(lifeOf(result));
  return result;
}

/**
 * Incomes and paid expenses, each at the fund that really paid (FR-F31). Every total, chart
 * and file is made of these, so none of them can say something else about a fund.
 */
export async function getEntries(
  book: FinanceBook,
  from: string,
  to: string,
): Promise<Loaded<FinanceEntry[]>> {
  const [entries, funds] = await Promise.all([
    readEntries(book, from, to),
    BOOKS[book].funds ? getFundBook() : null,
  ]);
  if (entries.error !== null || funds === null) return entries;
  if (funds.error !== null) return funds;
  return { data: byPayer(entries.data, funds.data), error: null };
}

async function readEntries(book: FinanceBook, from: string, to: string) {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await loadEntries(await createClient(), book, from, to);
  cacheLife(lifeOf(result));
  return result;
}

/** The funds, all of them the resort's, and what the bank paid for the cash fund (FR-F31). */
async function getFundBook() {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await loadFundBook(await createClient());
  cacheLife(lifeOf(result));
  return result;
}

export async function getBalances(): Promise<Loaded<AccountBalance[]>> {
  const funds = await getFundBook();
  return funds.error !== null
    ? funds
    : { data: funds.data.balances, error: null };
}
