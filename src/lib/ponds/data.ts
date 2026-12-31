import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { FINANCE_TAG, NOT_KEPT, PONDS_TAG, SCREEN_LIFE } from "@/lib/cache";
import type { Loaded } from "@/lib/finance/queries";
import { getFishBook } from "@/lib/fish/data";
import { listEntries, loadCrop, loadFarm, lotSales } from "@/lib/ponds/queries";
import type { LotSale } from "@/lib/ponds/types";
import { createClient } from "@/lib/supabase/server";

/** What the screens of the ponds read, cached like the other screens (ADR 0007). */

const keep = <T extends Loaded<unknown>>(result: T): T => {
  cacheTag(PONDS_TAG);
  cacheLife(result.error === null ? SCREEN_LIFE : NOT_KEPT);
  return result;
};

export async function getFarm() {
  "use cache: private";
  return keep(await loadFarm(await createClient()));
}

export async function getCrop(id: string) {
  "use cache: private";
  return keep(await loadCrop(await createClient(), id));
}

export async function getEntries(crop: string) {
  "use cache: private";
  return keep(await listEntries(await createClient(), crop));
}

/** The lots of the weighing book. Without them the ponds still work: then nothing is tied. */
export async function getLotSales(): Promise<LotSale[]> {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const book = await getFishBook();
  cacheLife(book.error === null ? SCREEN_LIFE : NOT_KEPT);
  return lotSales(book.data ?? []);
}
