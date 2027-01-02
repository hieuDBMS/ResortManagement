"use client";

import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { useRef, useState } from "react";

import {
  PERIOD_ARROW,
  PeriodControl,
} from "@/components/finance/period-control";
import { PeriodForm } from "@/components/finance/period-form";
import { CURRENT_PERIOD } from "@/components/finance/report/kind-tabs";
import { ControlSkeleton } from "@/components/manager/skeletons";
import { useGlide } from "@/components/manager/use-glide";
import { Button } from "@/components/ui/button";
import { BOARD_KINDS, periodName } from "@/lib/finance/board";
import {
  isRunning,
  parseRange,
  rangeAt,
  type RangeKind,
  type ReportRange,
} from "@/lib/finance/range";

/** On a phone the period stands above the kinds of periods. */
const BAR =
  "flex gap-2.5 max-sm:flex-col sm:items-center sm:justify-between sm:gap-3";
const SWITCH = "grid shrink-0 auto-cols-fr grid-flow-col sm:w-64";

/**
 * The one period of the overview (FR-D16): the arrows go to the one before and after, a tap on
 * it opens a calendar with every day, week, month, quarter and year, and the switch changes
 * between the kinds that are looked at most.
 */
export function BoardPeriodBar({
  range,
  today,
  pending,
  onPick,
  onKind,
}: {
  range: ReportRange;
  today: string;
  /** True while the server works it out. */
  pending: boolean;
  onPick: (range: ReportRange) => void;
  /** The same time as another kind of period. */
  onKind: (kind: RangeKind) => void;
}) {
  const [open, setOpen] = useState(false);
  const kinds = useRef<HTMLDivElement>(null);
  useGlide(kinds);
  const { kind } = range;
  const neighbour = (query: string) =>
    parseRange(Object.fromEntries(new URLSearchParams(query)), today);
  const next = neighbour(range.next);
  const home = kind === "custom" ? "month" : kind;
  const back = `Về ${CURRENT_PERIOD[home]}`;
  return (
    <div className={BAR}>
      <div className="flex min-w-0 items-center gap-2">
        <PeriodControl
          name={periodName(range, today)}
          title="Xem tổng quan của"
          showing={range.label.toLowerCase()}
          pending={pending}
          open={open}
          onOpenChange={setOpen}
          before={
            <button
              type="button"
              aria-label="Kỳ trước"
              onClick={() => onPick(neighbour(range.prev))}
              className={PERIOD_ARROW}
            >
              <ChevronLeft aria-hidden />
            </button>
          }
          after={
            <button
              type="button"
              aria-label="Kỳ sau"
              // Nothing has been written down there.
              disabled={next.from > today}
              onClick={() => onPick(next)}
              className={PERIOD_ARROW}
            >
              <ChevronRight aria-hidden />
            </button>
          }
        >
          <PeriodForm
            range={range}
            today={today}
            onPick={(picked) => {
              setOpen(false);
              onPick(picked);
            }}
          />
        </PeriodControl>
        {isRunning(range, today) && kind !== "custom" ? null : (
          <Button
            variant="outline"
            aria-label={back}
            className="shrink-0 rounded-full max-sm:size-11 max-sm:px-0 tiny:hidden"
            onClick={() => onPick(rangeAt(home, today))}
          >
            <RotateCcw aria-hidden />
            <span className="max-sm:hidden">{back}</span>
          </Button>
        )}
      </div>
      <div
        ref={kinds}
        role="group"
        aria-label="Xem theo"
        className={`${SWITCH} switch-box`}
      >
        {BOARD_KINDS.map((option) => (
          <button
            key={option.kind}
            type="button"
            aria-pressed={option.kind === kind}
            onClick={() => onKind(option.kind)}
            className="switch-option h-8 text-sm pointer-coarse:h-10"
          >
            {option.name}
          </button>
        ))}
      </div>
    </div>
  );
}

export const BoardPeriodSkeleton = () => (
  <div className={BAR}>
    <ControlSkeleton className="h-9 sm:w-60.5 pointer-coarse:h-11 sm:pointer-coarse:w-62.5" />
    <ControlSkeleton className="h-10 sm:w-64 pointer-coarse:h-12" />
  </div>
);
