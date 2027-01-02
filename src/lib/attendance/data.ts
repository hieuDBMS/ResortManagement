import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import {
  listEmployees,
  loadSheet,
  loadSheets,
  loadToday,
} from "@/lib/attendance/queries";
import { ATTENDANCE_TAG, NOT_KEPT, SCREEN_LIFE } from "@/lib/cache";
import type { Loaded } from "@/lib/finance/queries";
import { createClient } from "@/lib/supabase/server";

/** What the attendance screens read, cached like the finance data (ADR 0007). */

const lifeOf = (result: Loaded<unknown>) =>
  result.error === null ? SCREEN_LIFE : NOT_KEPT;

export async function getEmployees() {
  "use cache: private";
  cacheTag(ATTENDANCE_TAG);
  const result = await listEmployees(await createClient());
  cacheLife(lifeOf(result));
  return result;
}

export async function getSheet(month: string, today: string) {
  "use cache: private";
  cacheTag(ATTENDANCE_TAG);
  const result = await loadSheet(await createClient(), month, today);
  cacheLife(lifeOf(result));
  return result;
}

/** Several months at once, for what their pay comes to (FR-D17). */
export async function getSheets(months: string[], today: string) {
  "use cache: private";
  cacheTag(ATTENDANCE_TAG);
  const result = await loadSheets(await createClient(), months, today);
  cacheLife(lifeOf(result));
  return result;
}

export async function getTodaySummary(today: string) {
  "use cache: private";
  cacheTag(ATTENDANCE_TAG);
  const result = await loadToday(await createClient(), today);
  cacheLife(lifeOf(result));
  return result;
}
