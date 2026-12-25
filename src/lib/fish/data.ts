import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { FINANCE_TAG, NOT_KEPT, SCREEN_LIFE } from "@/lib/cache";
import { loadFishBook, loadFishLot } from "@/lib/fish/queries";
import type { Loaded } from "@/lib/finance/queries";
import { createClient } from "@/lib/supabase/server";

/**
 * The first look at the weighing book, cached like the other screens (ADR 0007). The
 * browser writes to the book without a Server Action, so there is no tag of its own to
 * clear: every screen asks for news as soon as it is shown. FINANCE_TAG is there because
 * a lot shows the income that was recorded for it.
 */

const lifeOf = (result: Loaded<unknown>) =>
  result.error === null ? SCREEN_LIFE : NOT_KEPT;

export async function getFishBook() {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await loadFishBook(await createClient());
  cacheLife(lifeOf(result));
  return result;
}

export async function getFishLot(id: string) {
  "use cache: private";
  cacheTag(FINANCE_TAG);
  const result = await loadFishLot(await createClient(), id);
  cacheLife(lifeOf(result));
  return result;
}
