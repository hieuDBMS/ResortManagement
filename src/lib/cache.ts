/**
 * Cache settings for per-user reads ("use cache: private"). Nothing is kept
 * on the server between requests in production: one request shares a result,
 * and the user's own browser keeps the rendered screen for `stale` seconds.
 * A Server Action that calls updateTag() clears the browser's copy at once.
 */

/** Everything derived from incomes, expenses and the finance catalogues. */
export const FINANCE_TAG = "finance";

/**
 * Data a screen shows. Going back to a screen within a minute is instant;
 * changes made by other people appear after a minute at the latest.
 */
export const SCREEN_LIFE = { stale: 60, revalidate: 60, expire: 600 };

/** For a failed read, so that the next visit tries again. */
export const NOT_KEPT = { stale: 0, revalidate: 0, expire: 1 };
