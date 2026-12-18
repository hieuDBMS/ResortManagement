import type { ReactNode } from "react";

import { Sparkline } from "@/components/charts/sparkline";
import { Delta } from "@/components/finance/report/delta";
import { formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/** A headline figure of the report with its change and trend. */
export function KpiCard({
  label,
  value,
  change,
  trend,
  color,
  upIsGood,
  as,
  large = false,
  className,
  children,
}: {
  label: string;
  value: number;
  /** The same days on both sides; null without a comparison. */
  change: { current: number; previous: number; label: string } | null;
  trend: number[];
  color: string;
  upIsGood?: boolean;
  as?: "percent" | "money";
  large?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col justify-between gap-3 overflow-hidden rounded-xl border bg-card shadow-sm",
        className,
      )}
    >
      <div className="px-5 pt-5 last:pb-5">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p
          className={cn(
            "mt-1 font-semibold tracking-tight",
            large ? "text-3xl sm:text-4xl" : "text-2xl",
            value < 0 && "text-destructive",
          )}
        >
          {formatVND(value)}
        </p>
        {change ? (
          <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
            <Delta
              current={change.current}
              previous={change.previous}
              upIsGood={upIsGood}
              as={as}
            />
            so với {change.label}
          </p>
        ) : null}
        {children}
      </div>
      <Sparkline values={trend} color={color} />
    </div>
  );
}
