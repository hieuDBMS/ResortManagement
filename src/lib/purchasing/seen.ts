"use client";

import { useMemo, useSyncExternalStore } from "react";

/**
 * Which requests of the bell this person has seen (FR-P07, FR-P08), in this browser only. On
 * another device they are announced once more, which is better than never.
 */

const PREFIX = "purchase-requests-seen:";
const listeners = new Set<() => void>();
/** Used when storage is switched off or full: holds until the page is loaded again. */
const memory = new Map<string, string>();

function read(userId: string): string {
  const kept = memory.get(userId);
  if (kept !== undefined) return kept;
  try {
    return localStorage.getItem(PREFIX + userId) ?? "";
  } catch {
    return "";
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Null until the browser has looked, so nothing is announced too early. */
export function useSeen(userId: string): ReadonlySet<string> | null {
  const stored = useSyncExternalStore(
    subscribe,
    () => read(userId),
    () => null,
  );
  return useMemo(
    () => (stored === null ? null : new Set(stored.split(" "))),
    [stored],
  );
}

/**
 * Adds `keys` (alertKey) to what was seen. Only keys in `current` are kept, so
 * the list does not grow for ever.
 */
export function markSeen(userId: string, keys: string[], current: string[]) {
  const before = read(userId);
  const seen = new Set([...before.split(" "), ...keys]);
  const next = current.filter((key) => seen.has(key)).join(" ");
  if (next === before) return;
  try {
    localStorage.setItem(PREFIX + userId, next);
    memory.delete(userId);
  } catch {
    memory.set(userId, next);
  }
  listeners.forEach((listener) => listener());
}
