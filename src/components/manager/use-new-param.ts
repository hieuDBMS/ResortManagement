"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Something in the address that a screen does once when it opens, such as "?new=1". It is
 * taken out of the address at once, so that a reload or "Back" does not do it again. `load`
 * starts downloading what is needed for it (usePart) and must stay the same function.
 *
 * Only for the screen's own address: the screen that is being left sees the new one too, for a
 * moment. It opened its own form out of sight, waiting there for whoever came back, and took
 * the word away from the screen it was meant for.
 */
export function useOnceParam(
  name: string,
  onValue: (value: string) => void,
  load?: (value: string) => void,
) {
  const path = usePathname();
  const [own] = useState(path);
  const asked = useSearchParams()?.get(name) ?? null;
  const wanted = path === own ? asked : null;
  const [handled, setHandled] = useState<string | null>(null);
  if (wanted !== handled) {
    setHandled(wanted);
    if (wanted) onValue(wanted);
  }

  useEffect(() => {
    if (!wanted) return;
    load?.(wanted);
    const url = new URL(window.location.href);
    url.searchParams.delete(name);
    window.history.replaceState(null, "", url);
  }, [name, wanted, load]);
}

/**
 * "?new=1" in the address opens the form of a new record: the quick search and the
 * overview link to it. A screen with several forms names one: "?new=receipt".
 */
export const useNewParam = (
  onNew: (what: string) => void,
  load: (what: string) => void,
) => useOnceParam("new", onNew, load);
