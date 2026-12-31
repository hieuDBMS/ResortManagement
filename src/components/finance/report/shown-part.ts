"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";

import { useWhenIdle } from "@/components/manager/use-when-idle";
import { parseView, type ReportViewId } from "@/lib/finance/range";

/** The part that was tapped, for as long as the address does not say so yet. */
let tapped: { address: string; part: ReportViewId } | null = null;
const listeners = new Set<() => void>();

function tell(next: typeof tapped) {
  tapped = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/**
 * The part of the report on screen. The address says which (FR-D09), but a tap shows it at
 * once: telling the router first would make everything that reads the address go before it.
 */
export function useShownPart(): ReportViewId {
  const params = useSearchParams();
  const address = params.toString();
  const tap = useSyncExternalStore(
    subscribe,
    () => (tapped?.address === address ? tapped.part : null),
    () => null,
  );
  return tap ?? parseView(params.get("view"));
}

/**
 * For the row of parts: which one is marked, and how to choose another. Each step has a
 * picture of its own, so none waits for the next: the mark, the part, then the address.
 */
export function useChoosePart() {
  const address = useSearchParams().toString();
  const shown = useShownPart();
  const [marked, setMarked] = useState<ReportViewId | null>(null);
  // The address has caught up: from here on it is right again, also for "Back".
  useEffect(() => () => tell(null), [address]);

  function choose(part: ReportViewId, url: string, onShown: () => void) {
    setMarked(part);
    afterPaint(() => {
      setMarked((now) => (now === part ? null : now));
      tell({ address, part });
      onShown();
      afterPaint(() => {
        // Another tap in the meantime, or another screen: that one counts.
        if (tapped?.part === part) window.history.replaceState(null, "", url);
      });
    });
  }
  return { marked: marked ?? shown, choose };
}

const afterPaint = (task: () => void) =>
  requestAnimationFrame(() => setTimeout(task));

/**
 * Whether a part of the report is on the page. The one on screen comes first and alone: the
 * others are three quarters of the report. They follow, hidden, when the device is idle, so that
 * a tap finds them; and at the latest when the report is printed, as paper shows them all.
 */
export function useOnPage(shown: boolean) {
  const [ready, now] = useWhenIdle(shown);
  useEffect(() => {
    if (ready) return;
    window.addEventListener("beforeprint", now);
    return () => window.removeEventListener("beforeprint", now);
  }, [ready, now]);
  return ready;
}
