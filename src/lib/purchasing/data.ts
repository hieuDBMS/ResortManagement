import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { NOT_KEPT, PURCHASING_TAG, SCREEN_LIFE } from "@/lib/cache";
import type { Loaded } from "@/lib/finance/queries";
import type { AlertKind } from "@/lib/purchasing/alerts";
import {
  listForAlerts,
  listPending,
  listRequests,
  loadRequest,
} from "@/lib/purchasing/queries";
import { createClient } from "@/lib/supabase/server";

/** What the purchasing screens read, cached like the finance data (ADR 0007). */

const lifeOf = (result: Loaded<unknown>) =>
  result.error === null ? SCREEN_LIFE : NOT_KEPT;

export async function getRequests() {
  "use cache: private";
  cacheTag(PURCHASING_TAG);
  const result = await listRequests(await createClient());
  cacheLife(lifeOf(result));
  return result;
}

export async function getPendingRequests() {
  "use cache: private";
  cacheTag(PURCHASING_TAG);
  const result = await listPending(await createClient());
  cacheLife(lifeOf(result));
  return result;
}

/** What the bell of the console header tells about (FR-P07, FR-P08). */
export async function getAlertRequests(kind: AlertKind) {
  "use cache: private";
  cacheTag(PURCHASING_TAG);
  const result = await listForAlerts(await createClient(), kind);
  cacheLife(lifeOf(result));
  return result;
}

export async function getRequest(id: string) {
  "use cache: private";
  cacheTag(PURCHASING_TAG);
  const result = await loadRequest(await createClient(), id);
  cacheLife(lifeOf(result));
  return result;
}
