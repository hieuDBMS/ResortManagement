"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * A text kept in this browser's localStorage, read without an effect: the server and
 * the first render see null, then React reads the browser's value (as the holiday
 * theme does, ADR 0018). Other tabs' changes come through the "storage" event.
 * Storage may be switched off in a private window: the value then lasts while the
 * page is open.
 */

const memory = new Map<string, string | null>();
const listeners = new Set<() => void>();

export function readStored(key: string): string | null {
  if (memory.has(key)) return memory.get(key)!;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function writeStored(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    memory.delete(key);
  } catch {
    memory.set(key, value);
  }
  listeners.forEach((listener) => listener());
}

export function useStoredText(
  key: string,
): [string | null, (value: string | null) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => readStored(key),
    () => null,
  );
  const set = useCallback(
    (next: string | null) => writeStored(key, next),
    [key],
  );
  return [value, set];
}
