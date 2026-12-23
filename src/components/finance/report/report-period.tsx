"use client";

import { ChevronDown, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { PeriodGrid } from "@/components/finance/report/period-grid";
import { useReportAddress } from "@/components/finance/report/use-report-address";
import { NavIcon, NavLink } from "@/components/manager/nav-link";
import { Skeleton } from "@/components/manager/skeletons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { dayMonth } from "@/lib/calendar";
import { todayInResort } from "@/lib/finance/period";
import {
  addDays,
  comparisonOf,
  customRange,
  isRunning,
  rangeAt,
  type CompareMode,
  type RangeKind,
  type ReportRange,
} from "@/lib/finance/range";
import { cn } from "@/lib/utils";

const KINDS: Array<{ kind: RangeKind; name: string }> = [
  { kind: "month", name: "Tháng" },
  { kind: "quarter", name: "Quý" },
  { kind: "year", name: "Năm" },
  { kind: "custom", name: "Tùy chọn" },
];

const COMPARE: Array<{ mode: CompareMode; name: string }> = [
  { mode: "previous", name: "Kỳ trước" },
  { mode: "yoy", name: "Năm trước" },
  { mode: "none", name: "Không so" },
];

/** The previous year and "the same time last year" are the same thing. */
export const compareModes = (range: ReportRange) =>
  range.kind === "year" ? COMPARE.filter((c) => c.mode !== "yoy") : COMPARE;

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

  return (
    <div className="flex min-w-0 rounded-xl border border-input bg-card shadow-xs group-has-data-no-access/report:hidden max-sm:flex-1 sm:h-9 print:hidden pointer-coarse:h-11">
      <Arrow href={href(range.prev)} label="Kỳ trước" icon={ChevronLeft} />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger className="flex min-w-0 flex-1 flex-col items-center justify-center border-x border-input px-2 text-sm leading-tight outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring sm:min-w-40 sm:px-3">
          <span className="flex max-w-full items-center gap-1 font-medium">
            <span aria-live="polite" className="truncate">
              {shortLabel(range, today)}
            </span>
            {pending ? (
              <Loader2
                aria-hidden
                data-pending
                className="size-4 shrink-0 animate-spin text-muted-foreground"
              />
            ) : (
              <ChevronDown
                aria-hidden
                className="size-4 shrink-0 text-muted-foreground"
              />
            )}
          </span>
          {/* A wide screen has it beside the parts of the report. */}
          <span className="max-w-full truncate text-[11px] text-muted-foreground sm:hidden">
            {comparison ? `so với ${comparison.label}` : "không so sánh"}
          </span>
        </DialogTrigger>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Kỳ báo cáo</DialogTitle>
            <DialogDescription>
              Đang xem {range.label.toLowerCase()}.
            </DialogDescription>
          </DialogHeader>
          {/* Mounted on opening: starts again from the period on screen. */}
          <PeriodForm
            range={range}
            compare={compare}
            today={today}
            onPick={choose}
          />
        </DialogContent>
      </Dialog>
      <Arrow href={href(range.next)} label="Kỳ sau" icon={ChevronRight} />
    </div>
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
      className="grid w-10 shrink-0 place-items-center rounded-xl outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:w-11 [&_svg]:size-4"
    >
      <NavIcon icon={icon} />
    </NavLink>
  );
}

function PeriodForm({
  range,
  compare,
  today,
  onPick,
}: {
  range: ReportRange;
  compare: CompareMode;
  today: string;
  onPick: (query: string, mode?: CompareMode) => void;
}) {
  const [kind, setKind] = useState(range.kind);
  // From "Tháng 10" to "Quý": the calendar opens at the quarter of that month.
  const running = isRunning(range, today);
  const shown =
    kind === range.kind ? range : rangeAt(kind, running ? today : range.to);
  const modes = compareModes(range);

  const submitDates = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const from = String(form.get("from"));
    const to = String(form.get("to"));
    if (from && to) onPick(customRange(from, to).query);
  };

  return (
    <div className="min-w-0 space-y-4">
      <Tabs value={kind} onValueChange={(next) => setKind(next as RangeKind)}>
        <TabsList className="w-full" aria-label="Loại kỳ">
          {KINDS.map(({ kind: id, name }) => (
            <TabsTrigger key={id} value={id}>
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {kind === "custom" ? (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {[7, 30, 90].map((days) => {
              const { query } = customRange(addDays(today, 1 - days), today);
              return (
                <Button
                  key={days}
                  type="button"
                  variant="outline"
                  aria-pressed={query === range.query}
                  className="px-2 aria-pressed:border-primary aria-pressed:bg-accent"
                  onClick={() => onPick(query)}
                >
                  {days} ngày qua
                </Button>
              );
            })}
          </div>
          <form onSubmit={submitDates} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {(["from", "to"] as const).map((name) => (
                <label key={name} className="space-y-1.5 text-sm font-medium">
                  {name === "from" ? "Từ ngày" : "Đến ngày"}
                  <Input
                    type="date"
                    name={name}
                    defaultValue={shown[name]}
                    required
                    className="px-2 font-normal"
                  />
                </label>
              ))}
            </div>
            <Button type="submit" className="w-full">
              Xem
            </Button>
          </form>
        </div>
      ) : (
        <>
          <PeriodGrid
            key={kind}
            kind={kind}
            value={shown}
            today={today}
            onPick={(next) => onPick(next.query)}
          />
          {kind !== range.kind || !running ? (
            <Button
              variant="outline"
              className="w-full"
              onClick={() => onPick(rangeAt(kind, today).query)}
            >
              Xem{" "}
              {
                { month: "tháng này", quarter: "quý này", year: "năm nay" }[
                  kind
                ]
              }
            </Button>
          ) : null}
        </>
      )}

      {/* Beside the parts of the report on a wide screen (ReportBar). */}
      <fieldset className="border-t pt-4 sm:hidden">
        <legend className="sr-only">So sánh với</legend>
        <p aria-hidden className="mb-2 text-sm font-medium">
          So sánh với
        </p>
        <div className="grid auto-cols-fr grid-flow-col gap-2">
          {modes.map(({ mode, name }) => {
            const picked = mode === compare;
            return (
              <Button
                key={mode}
                type="button"
                variant="outline"
                aria-pressed={picked}
                className={cn("px-2", picked && "border-primary bg-accent")}
                onClick={() => onPick(range.query, mode)}
              >
                {name}
              </Button>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}

export function ReportPeriodSkeleton() {
  return (
    <Skeleton className="h-11 rounded-xl max-sm:flex-1 sm:h-9 sm:w-60 sm:pointer-coarse:h-11" />
  );
}
