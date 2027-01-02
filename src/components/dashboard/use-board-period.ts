"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";

import { boardRanges } from "@/lib/finance/board";
import { parseRange, type ReportRange } from "@/lib/finance/range";

const PATH = "/dashboard";

/** The address of a period; this month is the overview itself. */
const hrefOf = ({ query }: ReportRange, today: string) =>
  query === `month=${today.slice(0, 7)}` ? PATH : `${PATH}?${query}`;

/**
 * The period of the overview (FR-D16). It is in the address, so that it stays when the page is
 * loaded again and every card can follow it. A period whose days came with the page shows at
 * once, while the server works out the rest; for an older one the page waits for its days.
 */
export function useBoardPeriod({
  given,
  loaded,
  today,
}: {
  /** What the days on the page were read for. */
  given: ReportRange;
  loaded: { from: string; to: string };
  today: string;
}) {
  const router = useRouter();
  const asked = parseRange(Object.fromEntries(useSearchParams()), today);
  const [pending, startTransition] = useTransition();
  /** The last of the periods side by side: they stay in place when one of them is tapped. */
  const [held, setHeld] = useState<ReportRange | null>(null);
  const beside = (range: ReportRange) =>
    boardRanges(range, today, loaded, held);
  // Without a network the address can be ahead of the page.
  const [range, showAtOnce] = useOptimistic(beside(asked) ? asked : given);
  const [coming, announce] = useOptimistic<ReportRange | null>(null);
  const ranges = beside(range) ?? [range];

  return {
    range,
    /** The period and those beside it, the oldest first. */
    ranges,
    pending,
    /** Another period that is not on the page yet. */
    coming,
    go(next: ReportRange) {
      if (next.query === (coming ?? range).query) return;
      const last = ranges.at(-1)!;
      setHeld(last);
      const href = hrefOf(next, today);
      const here = boardRanges(next, today, loaded, last) !== null;
      if (here && !navigator.onLine) {
        // Nothing to ask: Next.js would leave for the page that says there is no network.
        window.history.replaceState(null, "", href);
        return;
      }
      startTransition(() => {
        if (here) showAtOnce(next);
        else announce(next);
        // "Back" leaves the overview, however many periods were looked at.
        router.replace(href, { scroll: false });
      });
    },
  };
}
