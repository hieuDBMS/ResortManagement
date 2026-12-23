import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";

import { formatCompactVND, formatPercent, percentChange } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Less than half a per cent is no news, neither good nor bad. */
const MIN_NEWS = 0.005;

/**
 * How a figure changed: an arrow, a sign and a size, green for good news and
 * red for bad. `as="money"` is for figures that can be negative, where a
 * percentage says nothing (from −1 tr to +100 tr is not "10.100%").
 */
export function Delta({
  current,
  previous,
  upIsGood = true,
  as = "percent",
}: {
  current: number;
  previous: number;
  upIsGood?: boolean;
  as?: "percent" | "money";
}) {
  const diff = current - previous;
  const ratio = percentChange(current, previous);
  const up = diff > 0;
  const same =
    diff === 0 ||
    (as === "percent" && ratio !== null && Math.abs(ratio) < MIN_NEWS);
  const Arrow = same ? Minus : up ? ArrowUpRight : ArrowDownRight;
  const size =
    as === "money"
      ? formatCompactVND(Math.abs(diff))
      : ratio === null
        ? "mới"
        : formatPercent(Math.abs(ratio));
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium whitespace-nowrap tabular-nums",
        same
          ? "bg-muted text-muted-foreground"
          : up === upIsGood
            ? "bg-success/10 text-success"
            : "bg-destructive/10 text-destructive",
      )}
    >
      <Arrow className="size-3.5" aria-hidden />
      {same || (as === "percent" && ratio === null) ? "" : up ? "+" : "−"}
      {size}
    </span>
  );
}
