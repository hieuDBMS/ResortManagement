"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";

import { DayGrid } from "@/components/finance/report/day-grid";
import { Button } from "@/components/ui/button";
import {
  parseRange,
  type RangeKind,
  type ReportRange,
} from "@/lib/finance/range";
import { cn } from "@/lib/utils";

/** Years shown at once when picking a year. */
const YEARS = 6;

type Props<Kind> = {
  kind: Kind;
  value: ReportRange;
  today: string;
  onPick: (range: ReportRange) => void;
};

/** A calendar of days, weeks, months, quarters or years: one tap picks the period. */
export function PeriodGrid({
  kind,
  ...props
}: Props<Exclude<RangeKind, "custom">>) {
  return kind === "day" || kind === "week" ? (
    <DayGrid kind={kind} {...props} />
  ) : (
    <YearGrid kind={kind} {...props} />
  );
}

function YearGrid({
  kind,
  value,
  today,
  onPick,
}: Props<"month" | "quarter" | "year">) {
  const [year, setYear] = useState(Number(value.to.slice(0, 4)));
  const years = Array.from({ length: YEARS }, (_, i) => year - YEARS + 1 + i);
  const step = kind === "year" ? YEARS : 1;

  const cells =
    kind === "month"
      ? Array.from({ length: 12 }, (_, i) => ({
          name: `Tháng ${i + 1}`,
          params: { month: `${year}-${String(i + 1).padStart(2, "0")}` },
        }))
      : kind === "quarter"
        ? [1, 2, 3, 4].map((q) => ({
            name: `Quý ${q}`,
            params: { quarter: `${year}-Q${q}` },
          }))
        : years.map((y) => ({ name: String(y), params: { year: String(y) } }));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={kind === "year" ? "Các năm trước" : "Năm trước"}
          disabled={year - step < 2005}
          onClick={() => setYear(year - step)}
        >
          <ChevronLeft aria-hidden />
        </Button>
        <span aria-live="polite" className="font-medium tabular-nums">
          {kind === "year" ? `${years[0]} – ${year}` : year}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={kind === "year" ? "Các năm sau" : "Năm sau"}
          disabled={year + step > 2099}
          onClick={() => setYear(year + step)}
        >
          <ChevronRight aria-hidden />
        </Button>
      </div>
      <div
        className={cn(
          "grid gap-2",
          kind === "quarter" ? "grid-cols-2" : "grid-cols-3",
        )}
      >
        {cells.map(({ name, params }) => {
          const range = parseRange(params, today);
          const picked = range.query === value.query;
          const current = today >= range.from && today <= range.to;
          return (
            <button
              key={name}
              type="button"
              aria-pressed={picked}
              onClick={() => onPick(range)}
              className={cn(
                "h-11 rounded-lg border text-sm font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                range.from > today && "text-muted-foreground",
                current && "border-foreground",
                picked &&
                  "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
              )}
            >
              {name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
