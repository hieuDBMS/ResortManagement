"use client";

import { ChevronDown, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";

import { PeriodGrid } from "@/components/finance/report/period-grid";
import { NavIcon, NavLink, NavPending } from "@/components/manager/nav-link";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { todayInResort } from "@/lib/finance/period";
import {
  addDays,
  customRange,
  isRunning,
  parseCompare,
  parseRange,
  rangeAt,
  reportQuery,
  type CompareMode,
  type RangeKind,
  type ReportRange,
} from "@/lib/finance/range";
import { cn } from "@/lib/utils";

const PATH = "/finance/reports";

const KINDS: Array<{ kind: RangeKind; name: string }> = [
  { kind: "month", name: "Tháng" },
  { kind: "quarter", name: "Quý" },
  { kind: "year", name: "Năm" },
  { kind: "custom", name: "Tùy chọn" },
];

/** `before` and `after` are left out on a phone, beside the period. */
const COMPARE: Array<{
  mode: CompareMode;
  before?: string;
  name: string;
  after?: string;
}> = [
  { mode: "previous", before: "So với ", name: "kỳ trước" },
  { mode: "yoy", before: "So với ", name: "năm trước" },
  { mode: "none", name: "Không so", after: " sánh" },
];

/** Picks the period of the report and what it is compared with, in the URL. */
export function ReportToolbar({
  today = todayInResort(),
}: {
  /** For tests. */
  today?: string;
}) {
  const params = Object.fromEntries(useSearchParams());
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const range = parseRange(params, today);
  const compare = parseCompare(params);
  const href = (query: string, mode = compare) =>
    `${PATH}?${reportQuery(query, mode)}`;
  const go = (url: string) =>
    startTransition(() => router.push(url, { scroll: false }));

  const running = isRunning(range, today);
  // Switching from "Tháng 10" to "Quý" opens the quarter of that month.
  const anchor = running ? today : range.to;
  // The previous year and "the same time last year" are the same thing.
  const modes =
    range.kind === "year" ? COMPARE.filter((c) => c.mode !== "yoy") : COMPARE;

  const submitDates = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const from = String(form.get("from"));
    const to = String(form.get("to"));
    if (from && to) go(href(customRange(from, to).query));
  };

  return (
    // On a phone only the row with the period stays at the top: "contents"
    // lets it stick for the length of the report, not just of this box.
    <div className="z-10 -mx-4 space-y-2 border-b bg-background/95 px-4 py-3 backdrop-blur max-sm:contents sm:sticky sm:top-14 lg:-mx-8 lg:px-8 print:hidden">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 max-sm:contents">
        <nav
          aria-label="Loại kỳ"
          className="flex rounded-lg bg-muted p-[3px] text-sm font-medium"
        >
          {KINDS.map(({ kind, name }) => (
            <NavLink
              key={kind}
              href={href(
                rangeAt(kind, kind === "custom" && !running ? today : anchor)
                  .query,
              )}
              scroll={false}
              aria-current={range.kind === kind ? "true" : undefined}
              className={cn(
                "rounded-md px-3 py-1 text-center whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-sm:flex-1 max-sm:px-1 pointer-coarse:py-2.5",
                range.kind === kind &&
                  "bg-background text-foreground shadow-sm",
              )}
            >
              {name}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2 max-sm:sticky max-sm:top-14 max-sm:z-10 max-sm:-mx-4 max-sm:flex-wrap max-sm:border-b max-sm:bg-background/95 max-sm:px-4 max-sm:py-2 max-sm:backdrop-blur sm:contents">
          <div className="flex items-center gap-1 max-sm:min-w-50 max-sm:flex-1 max-sm:gap-0">
            {range.prev ? (
              <Button
                asChild
                variant="outline"
                size="icon"
                className="max-sm:rounded-r-none"
              >
                <NavLink
                  href={href(range.prev)}
                  scroll={false}
                  aria-label="Kỳ trước"
                >
                  <NavIcon icon={ChevronLeft} />
                </NavLink>
              </Button>
            ) : null}
            {range.kind === "custom" ? (
              // The date fields below say the same on a phone.
              <span
                className="text-sm font-medium max-sm:sr-only"
                aria-live="polite"
              >
                {range.label}
              </span>
            ) : (
              <PeriodButton
                kind={range.kind}
                range={range}
                today={today}
                onPick={(next) => go(href(next.query))}
              />
            )}
            {range.next ? (
              <Button
                asChild
                variant="outline"
                size="icon"
                className="max-sm:rounded-l-none"
              >
                <NavLink
                  href={href(range.next)}
                  scroll={false}
                  aria-label="Kỳ sau"
                >
                  <NavIcon icon={ChevronRight} />
                </NavLink>
              </Button>
            ) : null}
            {!running ? (
              // No room on a phone: there the calendar has the same button.
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="max-sm:hidden"
              >
                <NavLink
                  href={href(rangeAt(range.kind, today).query)}
                  scroll={false}
                >
                  Về hiện tại
                  <NavPending />
                </NavLink>
              </Button>
            ) : null}
          </div>

          <div className="relative flex items-center gap-2 max-sm:min-w-28 max-sm:flex-1 sm:ml-auto">
            <Loader2
              aria-hidden
              className={cn(
                "size-4 shrink-0 text-muted-foreground opacity-0 max-sm:absolute max-sm:right-9",
                pending &&
                  "animate-spin opacity-100 transition-opacity delay-150",
              )}
            />
            <Select
              value={
                modes.some((m) => m.mode === compare) ? compare : "previous"
              }
              onValueChange={(mode) =>
                go(href(range.query, mode as CompareMode))
              }
            >
              <SelectTrigger
                aria-label="So sánh với"
                className="w-full min-w-0 sm:w-44"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {modes.map(({ mode, before, name, after }) => (
                  <SelectItem key={mode} value={mode}>
                    <span className="max-sm:inline-block max-sm:first-letter:uppercase">
                      {before ? (
                        <span className="max-sm:hidden">{before}</span>
                      ) : null}
                      {name}
                      {after ? (
                        <span className="max-sm:hidden">{after}</span>
                      ) : null}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {range.kind === "custom" ? (
        <form
          key={range.query}
          onSubmit={submitDates}
          className="flex flex-wrap items-center gap-2 max-sm:pt-3"
        >
          <Input
            type="date"
            name="from"
            aria-label="Từ ngày"
            defaultValue={range.from}
            required
            className="w-36 max-sm:min-w-32 max-sm:flex-1"
          />
          <span aria-hidden className="text-muted-foreground">
            –
          </span>
          <Input
            type="date"
            name="to"
            aria-label="Đến ngày"
            defaultValue={range.to}
            required
            className="w-36 max-sm:min-w-32 max-sm:flex-1"
          />
          <Button
            type="submit"
            variant="secondary"
            disabled={pending}
            className="max-sm:flex-1"
          >
            Xem
          </Button>
          {[7, 30, 90].map((days) => (
            <Button key={days} asChild variant="ghost" size="sm">
              <NavLink
                href={href(customRange(addDays(today, 1 - days), today).query)}
                scroll={false}
              >
                {days} ngày
              </NavLink>
            </Button>
          ))}
        </form>
      ) : null}
    </div>
  );
}

/** The period on screen; opens a calendar to jump to any other one. */
function PeriodButton({
  kind,
  range,
  today,
  onPick,
}: {
  kind: Exclude<RangeKind, "custom">;
  range: ReportRange;
  today: string;
  onPick: (range: ReportRange) => void;
}) {
  const [open, setOpen] = useState(false);
  const choose = (next: ReportRange) => {
    setOpen(false);
    if (next.query !== range.query) onPick(next);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          // Between the arrows on a phone, as one control of three parts.
          className="gap-1 px-1 has-[>svg]:px-1 max-sm:min-w-0 max-sm:flex-1 max-sm:rounded-none max-sm:border-y max-sm:shadow-xs sm:min-w-32"
        >
          <span aria-live="polite">{range.label}</span>
          <ChevronDown
            aria-hidden
            className="text-muted-foreground max-sm:hidden"
          />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Xem kỳ khác</DialogTitle>
          <DialogDescription>
            Đang xem {range.label.toLowerCase()}.
          </DialogDescription>
        </DialogHeader>
        <PeriodGrid kind={kind} value={range} today={today} onPick={choose} />
        <Button variant="outline" onClick={() => choose(rangeAt(kind, today))}>
          Xem kỳ hiện tại
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export function ReportToolbarSkeleton() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2 py-3 max-sm:pt-0">
      <Skeleton className="h-11 w-full sm:h-9 sm:w-72" />
      <Skeleton className="h-11 w-52 sm:h-9" />
      <Skeleton className="h-11 flex-1 sm:ml-auto sm:h-9 sm:w-44 sm:flex-none" />
    </div>
  );
}
