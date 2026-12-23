"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * "?new=1" in the address opens the form of a new record: the quick search and the
 * overview link to it. A screen with several forms names one: "?new=receipt". It is
 * taken out of the address at once, so that a reload or "Back" does not open the form
 * again. `load` starts downloading the form (usePart).
 */
export function useNewParam(onNew: (what: string) => void, load: () => void) {
  const wanted = useSearchParams()?.get("new") ?? null;
  const [handled, setHandled] = useState<string | null>(null);
  if (wanted !== handled) {
    setHandled(wanted);
    if (wanted) onNew(wanted);
  }

  useEffect(() => {
    if (!wanted) return;
    load();
    const url = new URL(window.location.href);
    url.searchParams.delete("new");
    window.history.replaceState(null, "", url);
  }, [wanted, load]);
}
