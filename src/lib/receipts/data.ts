import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import {
  FINANCE_TAG,
  INVENTORY_TAG,
  NOT_KEPT,
  RECEIPTS_TAG,
  SCREEN_LIFE,
} from "@/lib/cache";
import { driveReady } from "@/lib/drive/drive";
import { listPhotos, loadBill } from "@/lib/receipts/queries";
import type { PictureBook, ReceiptOwner } from "@/lib/receipts/types";
import { createClient } from "@/lib/supabase/server";

/** Pictures of the records of one kind dated from `from` to `to`, by record (FR-F26). */
export async function getPhotos(owner: ReceiptOwner, from: string, to: string) {
  "use cache: private";
  cacheTag(RECEIPTS_TAG);
  const result = await listPhotos(await createClient(), owner, { from, to });
  cacheLife(result.error === null ? SCREEN_LIFE : NOT_KEPT);
  return result;
}

/** For a list of records. A list never waits or fails for its pictures. */
export async function getPictureBook(
  owner: ReceiptOwner,
  from: string,
  to: string,
): Promise<PictureBook> {
  const photos = await getPhotos(owner, from, to);
  return { ready: driveReady(), byRecord: photos.data ?? {} };
}

/** One record with its pictures; null when there is no record with this id. */
export async function getBill(id: string) {
  "use cache: private";
  cacheTag(RECEIPTS_TAG, FINANCE_TAG, INVENTORY_TAG);
  const result = await loadBill(await createClient(), id);
  cacheLife(result.error === null ? SCREEN_LIFE : NOT_KEPT);
  return { ...result, ready: driveReady() };
}
