import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { FINANCE_TAG, INVENTORY_TAG, NOT_KEPT, SCREEN_LIFE } from "@/lib/cache";
import { monthPeriod } from "@/lib/finance/period";
import type { Loaded } from "@/lib/finance/queries";
import {
  listDocuments,
  loadInventoryCatalogs,
  loadStock,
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
