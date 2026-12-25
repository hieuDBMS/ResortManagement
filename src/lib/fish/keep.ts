/**
 * What this phone keeps of the weighing book in localStorage (ADR 0025): a copy of each
 * lot, and every row that the server has not confirmed yet, each under a key of its own.
 * A row is written here before the screen says that it is recorded. Without storage (a
 * private window, or it is full) rows live while the page is open.
 */

const ROW = "fish:row:";
const COPY = "fish:copy:";

export const copyKey = (lot: string) => `${COPY}${lot}`;
export const rowPrefix = (lot: string) => `${ROW}${lot}:`;
/** Which box this phone fills. */
export const targetKey = (lot: string) => `fish:at:${lot}`;
export const SETTINGS_KEY = "fish:settings";
export const LAST_LOT_KEY = "fish:last";

const memory = new Map<string, string>();

function write(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** False when it only lasts while the page is open. */
export function keep(key: string, value: string): boolean {
  let done = write(key, value);
  if (!done && key.startsWith(ROW)) {
    // The phone is full: what only waits here matters more than copies of the server's.
    keysFrom(COPY).forEach(forget);
    done = write(key, value);
  }
  if (done) memory.delete(key);
  else memory.set(key, value);
  return done;
}

export function kept(key: string): string | null {
  const held = memory.get(key);
  if (held !== undefined) return held;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function forget(key: string) {
  memory.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing was kept there.
  }
}

export function keysFrom(prefix: string): string[] {
  const keys = new Set([...memory.keys()].filter((k) => k.startsWith(prefix)));
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(prefix)) keys.add(key);
    }
  } catch {
    // Only what is in memory.
  }
  return [...keys];
}

/** A kept value; null when it is missing or damaged. */
export function keptJson<T>(key: string): T | null {
  try {
    return JSON.parse(kept(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

/** Lots with rows that the server has not confirmed. */
export const unsentLots = (): string[] => [
  ...new Set(keysFrom(ROW).map((key) => key.slice(ROW.length).split(":")[0])),
];

/** Lots that this phone can show without a network. */
export const keptLots = (): string[] => [
  ...new Set([
    ...unsentLots(),
    ...keysFrom(COPY).map((key) => key.slice(COPY.length)),
  ]),
];

/** For the sign-in page: the next person starts without them. Unsent rows stay. */
export function forgetCopies() {
  const waiting = new Set(unsentLots());
  for (const key of keysFrom(COPY)) {
    if (!waiting.has(key.slice(COPY.length))) forget(key);
  }
}
