import type { ReactNode } from "react";

import { Sparkline } from "@/components/charts/sparkline";
import { Delta } from "@/components/finance/report/delta";
import { formatCompactVND, formatPercent, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

type Figure = {
  label: string;
  value: number;
  /** The same days on both sides; null without a comparison. */
  change: { current: number; previous: number; label: string } | null;
  trend: number[];
  color: string;
};

const BOX =
  "flex flex-col justify-between gap-3 overflow-hidden rounded-xl border bg-card shadow-sm";

/** Income or expenses: two fit side by side on a phone, with a short figure. */
export function KpiCard({
  label,
  value,
  change,
  trend,
  color,
  upIsGood,
}: Figure & { upIsGood?: boolean }) {
  return (
    <div className={BOX}>
      <div className="px-4 pt-4 last:pb-4 sm:px-5 sm:pt-5">
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <span
            aria-hidden
            className="size-2.5 rounded-sm"
            style={{ background: color }}
          />
          {label}
        </p>
        <p className="mt-1 text-2xl font-semibold tracking-tight">
          <span aria-hidden className="sm:hidden">
            {formatCompactVND(value)}
          </span>
          <span className="max-sm:block max-sm:text-xs max-sm:font-normal max-sm:tracking-normal max-sm:text-muted-foreground">
            {formatVND(value)}
          </span>
        </p>
        {change ? (
          <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
            <Delta
              current={change.current}
              previous={change.previous}
              upIsGood={upIsGood}
            />
            {/* The card above already says what the period is compared with. */}
            <span className="max-sm:sr-only">so với {change.label}</span>
          </p>
        ) : null}
      </div>
      <Sparkline values={trend} color={color} />
    </div>
  );
}

/** The one number of the report: what is left, and how much was spent. */
export function HeroCard({
  label,
  value,
  change,
  trend,
  color,
  income,
  expense,
  children,
}: Figure & { income: number; expense: number; children?: ReactNode }) {
  const spent = income > 0 ? expense / income : null;
  return (
    <div className={cn(BOX, "col-span-2")}>
      <div className="px-4 pt-4 last:pb-4 sm:px-5 sm:pt-5">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p
          className={cn(
            "@container mt-1 font-semibold tracking-tight",
            value < 0 && "text-destructive",
          )}
        >
          <span className="block text-[clamp(1.5rem,11cqw,2.5rem)] leading-tight">
            {formatVND(value)}
          </span>
        </p>
        {change ? (
          <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
            <Delta
              current={change.current}
              previous={change.previous}
              as="money"
            />
            so với {change.label}
          </p>
        ) : null}
        {spent !== null ? (
          <div className="mt-4 space-y-1.5">
            <p className="flex justify-between gap-3 text-xs">
              <span>Đã chi {formatPercent(spent)} số tiền thu</span>
              <span className="text-muted-foreground">
                {spent > 1
                  ? `Vượt ${formatPercent(spent - 1)}`
                  : `Còn ${formatPercent(1 - spent)}`}
              </span>
            </p>
            <div
              aria-hidden
              className="h-2 overflow-hidden rounded-full bg-chart-1/25"
            >
              <div
                className="h-full rounded-full bg-chart-2"
                style={{ width: `${Math.min(1, spent) * 100}%` }}
              />
            </div>
          </div>
        ) : null}
        {children}
      </div>
      <Sparkline values={trend} color={color} />
    </div>
  );
}
