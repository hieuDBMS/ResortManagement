"use client";

import { useCallback, useEffect, useState, type ComponentType } from "react";

const PRELOAD_DELAY_MS = 1500;

/** Parts downloaded so far, by their loader. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const loaded = new WeakMap<object, ComponentType<any>>();

/**
 * A large part of a screen, such as a form, downloaded on its own once the
 * screen has settled, so it opens at once, also when the network is lost later.
 *
 * Not next/dynamic: that shows its placeholder for a moment every first time,
 * also when the part is already here, so a sheet came in twice (NFR-11). And a
 * failed download took the whole screen down; here `failed` says so, and
 * `load` tries again. `loader` must not change between renders.
 */
export function usePart<Props>(
  loader: () => Promise<ComponentType<Props>>,
  enabled = true,
) {
  const [Part, setPart] = useState<ComponentType<Props> | null>(
    () => loaded.get(loader) ?? null,
  );
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    if (loaded.has(loader)) return;
    setFailed(false);
    loader().then(
      (part) => {
        loaded.set(loader, part);
        // A function given to a state setter is called: wrap it.
        setPart(() => part);
      },
      () => setFailed(true),
    );
  }, [loader]);

  useEffect(() => {
    if (!enabled) return;
    const timer = setTimeout(load, PRELOAD_DELAY_MS);
    return () => clearTimeout(timer);
  }, [load, enabled]);

  return { Part, failed, load };
}
