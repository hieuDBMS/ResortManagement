"use client";

import { useEffect } from "react";

const PRELOAD_DELAY_MS = 1500;

/**
 * Downloads a part loaded with next/dynamic once the screen has settled, so it
 * opens at once, also when the network is lost later (a part that cannot be
 * downloaded takes the whole screen down). `load` must not change between
 * renders.
 */
export function usePreload(load: () => Promise<unknown>, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const timer = setTimeout(() => {
      // Not needed yet: opening the part tries again and reports a failure.
      load().catch(() => {});
    }, PRELOAD_DELAY_MS);
    return () => clearTimeout(timer);
  }, [load, enabled]);
}
