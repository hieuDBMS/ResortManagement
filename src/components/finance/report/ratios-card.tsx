import { ArrowDownRight, ArrowUpRight } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { CostRatio } from "@/lib/finance/analysis";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

/** A difference of less than half a point says nothing. */
const MIN_POINTS = 0.005;

/** Running costs against income (FR-D10), and how the share moved. */
export function RatiosCard({
  ratios,
  compared,
}: {
  ratios: CostRatio[];
  /** Name of the period compared with; null without one. */
  compared: string | null;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Chi phí trên doanh thu</CardTitle>
        <CardDescription>
          Càng thấp càng tốt{compared ? `, so với ${compared}` : ""}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="divide-y divide-border/70">
          {ratios.map((ratio) => (
            <div
              key={ratio.name}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 py-3 first:pt-0 last:pb-0"
            >
              <dt className="text-sm font-medium">{ratio.name}</dt>
              <dd className="text-right text-lg leading-6 font-semibold tracking-tight">
                {formatPercent(ratio.current)}
              </dd>
              <dd className="col-span-2 mt-1.5 h-1.5 rounded-full bg-muted">
                <span
                  aria-hidden
                  className="block h-full rounded-full bg-chart-2"
                  style={{ width: `${Math.min(1, ratio.current) * 100}%` }}
                />
              </dd>
              <dd className="col-span-2 mt-2 flex items-start justify-between gap-3 text-xs text-muted-foreground">
                <span className="pt-0.5">{ratio.hint}</span>
                <Points {...ratio} />
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

/** The change in points: from 30% to 33% is "+3 điểm", not "+10%". */
function Points({ current, previous }: CostRatio) {
  if (previous === null || Math.abs(current - previous) < MIN_POINTS) {
    return null;
  }
  const up = current > previous;
  const Arrow = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium whitespace-nowrap tabular-nums",
        up
          ? "bg-destructive/10 text-destructive"
          : "bg-success/10 text-success",
      )}
    >
      <Arrow aria-hidden className="size-3.5" />
      {up ? "+" : "−"}
      {formatPercent(Math.abs(current - previous)).replace("%", "")} điểm
    </span>
  );
}
