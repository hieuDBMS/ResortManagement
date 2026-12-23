import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { OpenDay } from "@/components/finance/report/day-book";
import { dayMonth, WEEKDAY_NAMES, weekdayOf } from "@/lib/calendar";
import type { BookFacts, DayTotal } from "@/lib/finance/day-book";
import { formatCompactVND, formatPercent, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/** What the days of the period say together (FR-D09): the best, the dearest, an average one. */
export function DayFacts({
  facts,
  className,
}: {
  facts: BookFacts;
  /** Columns of the tiles. */
  className?: string;
}) {
  const { bestIncome, mostSpent, average, surplus, days } = facts;
  return (
    <div className={cn("grid gap-3 sm:gap-4", className)}>
      <DayFact
        label="Ngày thu cao nhất"
        day={bestIncome}
        amount={bestIncome?.income}
        color="var(--chart-1)"
      />
      <DayFact
        label="Ngày chi cao nhất"
        day={mostSpent}
        amount={mostSpent?.expense}
        color="var(--chart-2)"
      />
      <Fact label="Trung bình một ngày">
        <dl className="grid grid-cols-2 gap-2">
          <Average name="Thu" amount={average.income} color="var(--chart-1)" />
          <Average name="Chi" amount={average.expense} color="var(--chart-2)" />
        </dl>
      </Fact>
      <Fact label="Ngày thu nhiều hơn chi">
        <p className="text-xl font-semibold tracking-tight">
          {surplus}
          <span className="text-sm font-normal text-muted-foreground">
            /{days} ngày
          </span>
        </p>
        <p className="text-xs text-muted-foreground">
          {formatPercent(surplus / Math.max(1, days))} số ngày đã qua
        </p>
      </Fact>
    </div>
  );
}

const BOX = "flex min-w-0 flex-col justify-between gap-2 panel p-4";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={BOX}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <div>{children}</div>
    </div>
  );
}

function DayFact({
  label,
  day,
  amount,
  color,
}: {
  label: string;
  day: DayTotal | null;
  amount?: number;
  color: string;
}) {
  if (!day || !amount) {
    return (
      <Fact label={label}>
        <p className="text-sm">Chưa có</p>
      </Fact>
    );
  }
  return (
    <OpenDay
      date={day.date}
      className={cn(
        BOX,
        "text-left transition-shadow outline-none hover:shadow-float focus-visible:ring-2 focus-visible:ring-ring",
      )}
    >
      <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <span
          aria-hidden
          className="size-2.5 shrink-0 rounded-sm"
          style={{ background: color }}
        />
        {label}
      </span>
      <span className="block">
        <span
          className="block text-xl font-semibold tracking-tight"
          title={formatVND(amount)}
        >
          {formatCompactVND(amount)}
        </span>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          {WEEKDAY_NAMES[weekdayOf(day.date)]}, {dayMonth(day.date)}
          <ChevronRight aria-hidden className="size-3.5 print:hidden" />
        </span>
      </span>
    </OpenDay>
  );
}

function Average({
  name,
  amount,
  color,
}: {
  name: string;
  amount: number;
  color: string;
}) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span
          aria-hidden
          className="size-2 shrink-0 rounded-sm"
          style={{ background: color }}
        />
        {name}
      </dt>
      <dd
        className="truncate font-semibold tracking-tight"
        title={formatVND(Math.round(amount))}
      >
        {formatCompactVND(Math.round(amount))}
      </dd>
    </div>
  );
}
