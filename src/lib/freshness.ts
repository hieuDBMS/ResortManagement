import { FRESH_SECONDS, SCREEN_LIFE } from "@/lib/cache";

/**
 * How old the screens are that this browser keeps (NFR-08, ADR 0032). A kept screen opens at
 * once, whatever its age; when it is older than a minute it is then loaded again behind the
 * figures on screen. Next.js does not say how old its copy is, so this notes when each address
 * was loaded; one that is not known counts as new, because opening it loads it.
 */
const loadedAt = new Map<string, number>();

/** The address without what changes only the view of the same data. */
function dataOf(href: string) {
  const url = new URL(href, "http://screen");
  for (const name of ["view", "day"]) url.searchParams.delete(name);
  return `${url.pathname}?${url.searchParams}`;
}

function ageOf(href: string, now: number) {
  const at = loadedAt.get(dataOf(href));
  return at === undefined ? undefined : now - at;
}

/** A screen is being loaded, because it is opened or somebody points at its link. */
export function noteLoading(href: string, now = Date.now()) {
  const age = ageOf(href, now);
  // Within its life the browser takes the copy that it has.
  if (age === undefined || age >= SCREEN_LIFE.stale * 1000) {
    loadedAt.set(dataOf(href), now);
  }
}

/** The screen on show was loaded again; a refresh also empties the browser's other copies. */
export function noteRefreshed(href: string, now = Date.now()) {
  loadedAt.clear();
  loadedAt.set(dataOf(href), now);
}

/** Something was saved: the server has told the browser to drop every copy. */
export const forgetLoaded = () => loadedAt.clear();

export const isOld = (href: string, now = Date.now()) =>
  (ageOf(href, now) ?? 0) >= FRESH_SECONDS * 1000;
