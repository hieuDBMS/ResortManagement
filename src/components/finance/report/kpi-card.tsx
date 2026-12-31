import type { CSSProperties, ReactNode } from "react";

import { Delta } from "@/components/finance/report/delta";
import { formatCompactVND, formatPercent, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

type Figure = {
  label: string;
  value: number;
  /** The same days on both sides; null without a comparison. */
  change: { current: number; previous: number; label: string } | null;
};

/** Income or expenses: two fit side by side on a phone, with a short figure. */
export function KpiCard({
  label,
  value,
  change,
  driver,
  color,
  upIsGood,
}: Figure & {
  color: string;
  upIsGood?: boolean;
  /** The source or category behind most of the change (FR-D10). */
  driver: { label: string; diff: number } | null;
}) {
  const full = formatVND(value);
  // As large as the card allows, so billions fit, on paper too.
  const fit = {
    "--fit": `clamp(1rem, ${(165 / full.length).toFixed(1)}cqw, 1.5rem)`,
  } as CSSProperties;
  return (
    <div className="flex flex-col justify-between gap-2 panel p-4 sm:p-5">
      <div>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <span
            aria-hidden
            className="size-2.5 rounded-sm"
            style={{ background: color }}
          />
          {label}
        </p>
        <p className="@container mt-1 text-2xl font-semibold tracking-tight">
          <span aria-hidden className="sm:hidden">
            {formatCompactVND(value)}
          </span>
          <span
            className="block max-sm:text-xs max-sm:font-normal max-sm:tracking-normal max-sm:text-muted-foreground sm:text-(length:--fit) sm:leading-8 sm:whitespace-nowrap"
            style={fit}
          >
            {full}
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
      {driver ? (
        <p className="text-xs text-balance text-muted-foreground">
          <span className="max-sm:block">
            {driver.diff > 0 ? "Tăng" : "Giảm"} nhiều nhất:
          </span>{" "}
          <span className="font-medium text-foreground">{driver.label}</span>{" "}
          <span className="whitespace-nowrap tabular-nums">
            {driver.diff > 0 ? "+" : ""}
            {formatCompactVND(driver.diff)}
          </span>
        </p>
      ) : null}
    </div>
  );
}

/** The one number of the report: the profit or loss, and how much was spent. */
export function HeroCard({
  label,
  value,
  change,
  income,
  expense,
  children,
}: Figure & { income: number; expense: number; children?: ReactNode }) {
  const spent = income > 0 ? expense / income : null;
  return (
    // The leading card of the report: on the resort's own green. Never lower than its
    // placeholder, also where nothing was sold yet (NFR-13).
    <div
      data-surface="feature"
      className="col-span-2 flex min-h-52 flex-col panel p-4 sm:min-h-55 sm:p-5 print:min-h-0"
    >
      <p className="text-sm text-muted-foreground">{label}</p>
      <p
        className={cn(
          "@container mt-1 font-semibold tracking-tight",
          value < 0 && "text-destructive",
        )}
      >
        <span className="block text-[clamp(1.5rem,11cqw,2.5rem)] leading-tight">
          {/* The label says whether it is a profit or a loss. */}
          {formatVND(Math.abs(value))}
        </span>
      </p>
      {change ? (
        <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
          <Delta
            current={change.current}
            previous={change.previous}
            as="result"
          />
          so với {change.label}
        </p>
      ) : null}
      <div className="mt-auto pt-4">
        {spent !== null ? (
          <div className="space-y-2">
            <div
              aria-hidden
              className="h-2 overflow-hidden rounded-full bg-chart-1/25"
            >
              <div
                className="h-full rounded-full bg-chart-2"
                style={{ width: `${Math.min(1, spent) * 100}%` }}
              />
            </div>
            <p className="flex justify-between gap-3 text-xs">
              <span>Đã chi {formatPercent(spent)} số tiền thu</span>
              <span className="text-muted-foreground">
                {spent > 1
                  ? `Vượt ${formatPercent(spent - 1)}`
                  : `Còn ${formatPercent(1 - spent)}`}
              </span>
            </p>
          </div>
        ) : expense > 0 ? (
          <p className="text-xs">Chưa có khoản thu nào trong kỳ.</p>
        ) : null}
        {children}
      </div>
    </div>
  );
}
