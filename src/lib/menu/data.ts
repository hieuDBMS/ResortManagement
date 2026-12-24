import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { MENU_LIFE, MENU_TAG, NOT_KEPT, SCREEN_LIFE } from "@/lib/cache";
import type { Loaded } from "@/lib/finance/queries";
import {
  loadDishes,
  loadMenu,
  loadOrderCounts,
  loadOrderingOpen,
  loadPlace,
  loadPlaces,
} from "@/lib/menu/queries";
import type { Dish } from "@/lib/menu/types";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";

/**
 * What the menu's pages read (ADR 0021). The guests' page reads public data with no
 * session, so one copy serves every guest ("use cache", NFR-12). Staff screens read
 * with their own session ("use cache: private", ADR 0007).
 */

const guestLife = (result: Loaded<unknown>) =>
  result.error === null ? MENU_LIFE : NOT_KEPT;
const staffLife = (result: Loaded<unknown>) =>
  result.error === null ? SCREEN_LIFE : NOT_KEPT;

/** The menu as every guest sees it. */
export async function getGuestMenu() {
  "use cache";
  cacheTag(MENU_TAG);
  const result = await loadMenu(createPublicClient(), true);
  cacheLife(guestLife(result));
  return result;
}

/**
 * The dishes by name and price, to fill in what was sold (FR-F25): public like the menu,
 * so one small copy serves everybody. Without them the form only suggests less.
 */
export async function getDishes(): Promise<Dish[]> {
  "use cache";
  cacheTag(MENU_TAG);
  const result = await loadDishes(createPublicClient());
  cacheLife(guestLife(result));
  return result.data ?? [];
}

/** The table or room of a QR code, and whether the kitchen takes orders. */
export async function getGuestPlace(token: string) {
  "use cache";
  cacheTag(MENU_TAG);
  const result = await loadPlace(createPublicClient(), token);
  cacheLife(guestLife(result));
  return result;
}

/** Everything on the menu, also what is taken off, for the manager's screen. */
export async function getMenuForStaff() {
  "use cache: private";
  cacheTag(MENU_TAG);
  const result = await loadMenu(await createClient(), false);
  cacheLife(staffLife(result));
  return result;
}

export async function getPlaces() {
  "use cache: private";
  cacheTag(MENU_TAG);
  const result = await loadPlaces(await createClient());
  cacheLife(staffLife(result));
  return result;
}

export async function getOrderingOpen() {
  "use cache: private";
  cacheTag(MENU_TAG);
  const result = await loadOrderingOpen(await createClient());
  cacheLife(staffLife(result));
  return result;
}

/** Orders of a day by status, at most a minute old; the kitchen reads them live. */
export async function getOrderCounts(day: string) {
  "use cache: private";
  cacheTag(MENU_TAG);
  const result = await loadOrderCounts(await createClient(), day);
  cacheLife(staffLife(result));
  return result;
}
