"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * "?new=1" in the address opens the form of a new record: the quick search and the
 * overview link to it. A screen with several forms names one: "?new=receipt". It is
 * taken out of the address at once, so that a reload or "Back" does not open the form
 * again. `load` starts downloading that form (usePart) and must stay the same function.
 */
export function useNewParam(
  onNew: (what: string) => void,
  load: (what: string) => void,
) {
  const wanted = useSearchParams()?.get("new") ?? null;
  const [handled, setHandled] = useState<string | null>(null);
  if (wanted !== handled) {
    setHandled(wanted);
    if (wanted) onNew(wanted);
  }

  useEffect(() => {
    if (!wanted) return;
    load(wanted);
    const url = new URL(window.location.href);
    url.searchParams.delete("new");
    window.history.replaceState(null, "", url);
  }, [wanted, load]);
}
