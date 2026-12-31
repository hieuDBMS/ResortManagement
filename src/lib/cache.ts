/**
 * Cache settings. Per-user reads use "use cache: private": nothing is kept
 * on the server between requests in production: one request shares a result,
 * and the user's own browser keeps the rendered screen for `stale` seconds.
 * A Server Action that calls updateTag() clears the browser's copy at once.
 */

/** Everything derived from incomes and expenses. */
export const FINANCE_TAG = "finance";

/**
 * Items, stock, documents and suppliers. What also depends on an expense (money
 * owed to a supplier) carries FINANCE_TAG as well.
 */
export const INVENTORY_TAG = "inventory";

/** Which pictures of bills belong to which record (FR-F26); the pictures are on Drive. */
export const RECEIPTS_TAG = "receipts";

/** Ponds, their crops and logs (FR-N01). */
export const PONDS_TAG = "ponds";

/** Purchase requests (FR-P01). */
export const PURCHASING_TAG = "purchasing";

/** Employees, attendance, its symbols and the public holidays (FR-H01). */
export const ATTENDANCE_TAG = "attendance";

/**
 * Data a screen shows. Going back to a screen within five minutes is instant. Changes made by
 * other people still appear after a minute: a kept screen that is older than FRESH_SECONDS is
 * loaded again behind its figures, as soon as somebody stays on it (LiveStatus, ADR 0032).
 */
export const SCREEN_LIFE = { stale: 300, revalidate: 60, expire: 600 };
export const FRESH_SECONDS = 60;

/** The guests' menu, tables and rooms (FR-Q01). Orders are read live, not cached. */
export const MENU_TAG = "menu";

/**
 * The menu as guests see it: one copy for everybody (ADR 0021). A manager's change
 * clears it at once with updateTag(MENU_TAG); a dish sold out on another server
 * shows within five minutes, and place_menu_order() refuses it before that.
 */
export const MENU_LIFE = { stale: 60, revalidate: 300, expire: 86_400 };

/** The finance catalogues: categories, departments, payment methods, accounts. */
export const CATALOG_TAG = "finance-catalogs";

/**
 * Catalogues are the same for all staff and rarely change, so the server does
 * keep them (ADR 0008). After 10 minutes the next visit gets the kept copy and
 * refreshes it in the background. A screen that edits them must call
 * updateTag(CATALOG_TAG).
 */
export const CATALOG_LIFE = { stale: 300, revalidate: 600, expire: 86_400 };

/**
 * Exchange rates (FR-F21, ADR 0012). Vietcombank asks for at most one request
 * every five minutes. After 15 minutes without visitors the next one waits for
 * new rates instead of getting the old ones.
 */
export const RATES_LIFE = { stale: 60, revalidate: 300, expire: 900 };

/** For a failed read, so that the next visit tries again. */
export const NOT_KEPT = { stale: 0, revalidate: 0, expire: 1 };
