import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { FINANCE_TAG, INVENTORY_TAG, NOT_KEPT, SCREEN_LIFE } from "@/lib/cache";
import { monthPeriod } from "@/lib/finance/period";
import type { Loaded } from "@/lib/finance/queries";
import {
  listDocuments,
  listSaleDocuments,
  loadInventoryCatalogs,
  loadSaleStock,
  loadStock,
  loadStockMoves,
  loadStockReport,
  loadSuppliers,
} from "@/lib/inventory/queries";
import { createClient } from "@/lib/supabase/server";

/**
 * What the inventory screens read, cached like the finance data (ADR 0007).
 * Reads that show an expense carry FINANCE_TAG too, so that paying it shows here.
 */

const lifeOf = (result: Loaded<unknown>) =>
  result.error === null ? SCREEN_LIFE : NOT_KEPT;

export async function getStock() {
  "use cache: private";
  cacheTag(INVENTORY_TAG);
  const result = await loadStock(await createClient());
  cacheLife(lifeOf(result));
  return result;
}

export async function getInventoryCatalogs() {
  "use cache: private";
  cacheTag(INVENTORY_TAG);
  const result = await loadInventoryCatalogs(await createClient());
  cacheLife(lifeOf(result));
  return result;
}

export async function getSuppliers() {
  "use cache: private";
  cacheTag(INVENTORY_TAG, FINANCE_TAG);
  const result = await loadSuppliers(await createClient());
  cacheLife(lifeOf(result));
  return result;
}

/** Documents of one month, `month` as "2026-12". */
export async function getDocuments(month: string) {
  "use cache: private";
  cacheTag(INVENTORY_TAG, FINANCE_TAG);
  const result = await listDocuments(await createClient(), monthPeriod(month));
  cacheLife(lifeOf(result));
  return result;
}

/** What decides which goods a bill takes, with what is left of them (FR-I15). */
export async function getSaleStock() {
  "use cache: private";
  cacheTag(INVENTORY_TAG);
  const result = await loadSaleStock(await createClient());
  cacheLife(lifeOf(result));
  return result;
}

/** Goods issues of the incomes of one month, `month` as "2026-12". */
export async function getSaleDocuments(month: string) {
  "use cache: private";
  cacheTag(INVENTORY_TAG);
  const result = await listSaleDocuments(
    await createClient(),
    monthPeriod(month),
  );
  cacheLife(lifeOf(result));
  return result;
}

/** Every movement of a period, and the first day with any (FR-D12). */
export async function getStockMoves(from: string, to: string) {
  "use cache: private";
  cacheTag(INVENTORY_TAG);
  const result = await loadStockMoves(await createClient(), from, to);
  cacheLife(lifeOf(result));
  return result;
}

export async function getStockReport(
  from: string,
  to: string,
  warehouse: string | null,
) {
  "use cache: private";
  cacheTag(INVENTORY_TAG);
  const result = await loadStockReport(
    await createClient(),
    from,
    to,
    warehouse,
  );
  cacheLife(lifeOf(result));
  return result;
}
