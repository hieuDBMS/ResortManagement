"use client";

import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTransition, type FormEvent } from "react";

import { NavIcon, NavLink, NavPending } from "@/components/manager/nav-link";
import { Skeleton } from "@/components/manager/skeletons";
import { Button } from "@/components/ui/button";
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
} from "@/lib/finance/range";
import { cn } from "@/lib/utils";

const PATH = "/finance/reports";

const KINDS: Array<{ kind: RangeKind; name: string }> = [
  { kind: "month", name: "Tháng" },
  { kind: "quarter", name: "Quý" },
  { kind: "year", name: "Năm" },
  { kind: "custom", name: "Tùy chọn" },
];

const COMPARE: Array<{ mode: CompareMode; name: string }> = [
  { mode: "previous", name: "So với kỳ trước" },
  { mode: "yoy", name: "So với năm trước" },
  { mode: "none", name: "Không so sánh" },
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
    <div className="z-10 -mx-4 space-y-2 border-b bg-background/95 px-4 py-3 backdrop-blur sm:sticky sm:top-14 lg:-mx-8 lg:px-8 print:hidden">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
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
                "rounded-md px-3 py-1 whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                range.kind === kind &&
                  "bg-background text-foreground shadow-sm",
              )}
            >
              {name}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-1">
          {range.prev ? (
            <Button asChild variant="outline" size="icon">
              <NavLink
                eager
                href={href(range.prev)}
                scroll={false}
                aria-label="Kỳ trước"
              >
                <NavIcon icon={ChevronLeft} />
              </NavLink>
            </Button>
          ) : null}
          <span
            className={cn(
              "text-center text-sm font-medium",
              range.prev && "min-w-28",
            )}
            aria-live="polite"
          >
            {range.label}
          </span>
          {range.next ? (
            <Button asChild variant="outline" size="icon">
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
            <Button asChild variant="ghost" size="sm">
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

        <div className="flex flex-row-reverse items-center gap-2 sm:ml-auto sm:flex-row">
          <Loader2
            aria-hidden
            className={cn(
              "size-4 text-muted-foreground opacity-0",
              pending &&
                "animate-spin opacity-100 transition-opacity delay-150",
            )}
          />
          <Select
            value={modes.some((m) => m.mode === compare) ? compare : "previous"}
            onValueChange={(mode) => go(href(range.query, mode as CompareMode))}
          >
            <SelectTrigger aria-label="So sánh với" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {modes.map(({ mode, name }) => (
                <SelectItem key={mode} value={mode}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {range.kind === "custom" ? (
        <form
          key={range.query}
          onSubmit={submitDates}
          className="flex flex-wrap items-center gap-2"
        >
          <Input
            type="date"
            name="from"
            aria-label="Từ ngày"
            defaultValue={range.from}
            required
            className="w-36"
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
            className="w-36"
          />
          <Button type="submit" variant="secondary" disabled={pending}>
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

export function ReportToolbarSkeleton() {
  return (
    <div className="flex flex-wrap gap-4 py-3">
      <Skeleton className="h-9 w-72" />
      <Skeleton className="h-9 w-52" />
      <Skeleton className="h-9 w-44 sm:ml-auto" />
    </div>
  );
}
