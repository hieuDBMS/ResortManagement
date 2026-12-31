"use client";

import { startTransition, useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";

/** Runs when the device has nothing else to do; older iPhones cannot tell. */
function whenIdle(task: () => void) {
  if (typeof window.requestIdleCallback !== "function") {
    const timer = setTimeout(task, 1500);
    return () => clearTimeout(timer);
  }
  const id = window.requestIdleCallback(task, { timeout: 4000 });
  return () => window.cancelIdleCallback(id);
}

/**
 * True from the moment something is needed, or else as soon as the device is idle: what a tap
 * will show is then on the page already, and what is on screen did not wait for it (FR-M10).
 * The second value makes it true at once, before the browser does anything else.
 */
export function useWhenIdle(needed: boolean) {
  const [ready, setReady] = useState(needed);
  if (needed && !ready) setReady(true);
  useEffect(() => {
    if (ready) return;
    return whenIdle(() => startTransition(() => setReady(true)));
  }, [ready]);
  const now = useCallback(() => flushSync(() => setReady(true)), []);
  return [ready || needed, now] as const;
}
