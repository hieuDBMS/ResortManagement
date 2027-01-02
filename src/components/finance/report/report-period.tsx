"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";

import {
  PERIOD_ARROW,
  PeriodControl,
} from "@/components/finance/period-control";
import { PeriodForm } from "@/components/finance/period-form";
import { useReportAddress } from "@/components/finance/report/use-report-address";
import { NavIcon, NavLink } from "@/components/manager/nav-link";
import { ControlSkeleton } from "@/components/manager/skeletons";
import { Button } from "@/components/ui/button";
import { dayMonth } from "@/lib/calendar";
import { todayInResort } from "@/lib/finance/period";
import {
  compareModesOf,
  comparisonOf,
  type CompareMode,
  type ReportRange,
} from "@/lib/finance/range";
import { cn } from "@/lib/utils";

const COMPARE: Record<CompareMode, string> = {
  previous: "Kỳ trước",
  week: "Tuần trước",
  yoy: "Năm trước",
  none: "Không so",
};

/** What the period can be compared with, by name. */
export const compareModes = ({ kind }: ReportRange) =>
  compareModesOf(kind).map((mode) => ({
    mode,
    name: kind === "day" && mode === "previous" ? "Hôm trước" : COMPARE[mode],
  }));

/** Custom dates in few characters; the year only where it is not this one. */
const shortLabel = ({ kind, from, to, label }: ReportRange, today: string) =>
  kind !== "custom" || from === to || to.slice(0, 4) !== today.slice(0, 4)
    ? label
    : `${dayMonth(from)} – ${dayMonth(to)}`;

/**
 * The period of the report between two arrows, as one control. A tap on the period
 * opens every other choice: month, quarter, year, any dates, and the comparison.
 */
export function ReportPeriod({
  today = todayInResort(),
}: {
  /** For tests. */
  today?: string;
}) {
  const { range, compare, href, go, pending } = useReportAddress(today);
  const [open, setOpen] = useState(false);
  const comparison = comparisonOf(range, compare, today);
  const choose = (query: string, mode = compare) => {
    setOpen(false);
    if (query !== range.query || mode !== compare) go(href(query, mode));
  };
  const modes = compareModes(range);
  const chosen = modes.some(({ mode }) => mode === compare)
    ? compare
    : "previous";

  return (
    <PeriodControl
      className="no-access:hidden"
      name={shortLabel(range, today)}
      // A wide screen has it beside the parts of the report.
      note={
        <span className="max-w-full truncate text-[11px] text-muted-foreground sm:hidden">
          {comparison ? (
            <>
              <span className="tiny:hidden">so với </span>
              {comparison.label}
            </>
          ) : (
            "không so sánh"
          )}
        </span>
      }
      title="Kỳ báo cáo"
      showing={range.label.toLowerCase()}
      pending={pending}
      open={open}
      onOpenChange={setOpen}
      before={
        <Arrow href={href(range.prev)} label="Kỳ trước" icon={ChevronLeft} />
      }
      after={
        <Arrow href={href(range.next)} label="Kỳ sau" icon={ChevronRight} />
      }
    >
      <PeriodForm
        range={range}
        today={today}
        onPick={({ query }) => choose(query)}
      >
        {/* Beside the parts of the report on a wide screen (ReportBar). */}
        <fieldset className="border-t pt-4 sm:hidden">
          <legend className="sr-only">So sánh với</legend>
          <p aria-hidden className="mb-2 text-sm font-medium">
            So sánh với
          </p>
          <div className="grid auto-cols-fr grid-flow-col gap-2">
            {modes.map(({ mode, name }) => {
              const picked = mode === chosen;
              return (
                <Button
                  key={mode}
                  type="button"
                  variant="outline"
                  aria-pressed={picked}
                  className={cn("px-2", picked && "border-primary bg-accent")}
                  onClick={() => choose(range.query, mode)}
                >
                  {name}
                </Button>
              );
            })}
          </div>
        </fieldset>
      </PeriodForm>
    </PeriodControl>
  );
}

function Arrow({
  href,
  label,
  icon,
}: {
  href: string;
  label: string;
  icon: typeof ChevronLeft;
}) {
  return (
    <NavLink
      href={href}
      scroll={false}
      aria-label={label}
      className={PERIOD_ARROW}
    >
      <NavIcon icon={icon} />
    </NavLink>
  );
}

export function ReportPeriodSkeleton() {
  return (
    <ControlSkeleton className="h-11 max-sm:flex-1 sm:h-9 sm:w-60.5 sm:pointer-coarse:h-11 sm:pointer-coarse:w-62.5" />
  );
}
