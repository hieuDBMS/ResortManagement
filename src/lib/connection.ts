"use client";

import { useSyncExternalStore } from "react";

/**
 * The browser's connection. Next.js has `experimental.useOffline`, but it sends
 * Server Actions again after an outage, which could save an income twice
 * (ADR 0009).
 */

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** False only when the device surely has no network; true during prerendering. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}

const PROBE_TIMEOUT_MS = 5000;

/**
 * Whether the app's server answers. Ask before router.refresh() in the
 * background: if its request fails, Next.js reloads the whole page, and
 * a readable screen would turn into the browser's error page.
 */
export async function serverReachable(): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    // A static file that the proxy skips, so it costs no Supabase request.
    await fetch("/favicon.ico", {
      method: "HEAD",
      cache: "no-store",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * True when screens should not be loaded ahead: the user asked the browser to
 * use less data, or the connection is so slow that loading ahead would hold up
 * the screen being opened. Safari and Firefox do not tell; they count as fast.
 */
export function savesData(): boolean {
  const { connection } = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  return (
    connection?.saveData === true ||
    ["slow-2g", "2g", "3g"].includes(connection?.effectiveType ?? "")
  );
}
