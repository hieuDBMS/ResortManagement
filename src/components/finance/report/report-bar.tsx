"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, type ReactNode } from "react";

import { compareModes } from "@/components/finance/report/report-period";
import { useReportAddress } from "@/components/finance/report/use-report-address";
import { Skeleton } from "@/components/manager/skeletons";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { todayInResort } from "@/lib/finance/period";
import {
  comparisonOf,
  parseView,
  REPORT_VIEWS,
  type CompareMode,
  type ReportRange,
  type ReportViewId,
} from "@/lib/finance/range";
import { cn } from "@/lib/utils";

/**
 * The parts of the report (FR-D09), and on a wide screen what it is compared with.
 * All parts are on the page already: changing between them asks the server for
 * nothing. The bar stays at the top of the screen while a part scrolls.
 */
export function ReportBar({
  today = todayInResort(),
}: {
  /** For tests. */
  today?: string;
}) {
  const { range, compare, view, href, go, pending } = useReportAddress(today);
  const start = useRef<HTMLDivElement>(null);
  const comparison = comparisonOf(range, compare, today);
  const modes = compareModes(range);
  const picked = modes.find(({ mode }) => mode === compare) ?? modes[0];

  function show(part: ReportViewId) {
    const url = new URL(
      href(range.query, compare, part),
      window.location.origin,
    );
    window.history.replaceState(null, "", url);
    // A part starts at its top, not where the last one was left.
    const top = start.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) start.current?.scrollIntoView();
  }

  return (
    <>
      <div ref={start} aria-hidden className="scroll-mt-14" />
      {/* A phone on its side has no height to spare for a bar that stays. */}
      <div className="sticky top-14 z-20 -mx-(--gutter) flex items-center gap-3 border-b border-border/70 bg-background px-(--gutter) py-2 group-has-data-no-access/report:hidden sm:py-2.5 print:hidden short:static">
        <nav
          aria-label="Các phần của báo cáo"
          className="grid h-10 auto-cols-fr grid-flow-col rounded-xl bg-muted p-1 text-sm font-medium max-sm:flex-1 pointer-coarse:h-11"
        >
          {REPORT_VIEWS.map(({ id }) => (
            <Link
              key={id}
              href={href(range.query, compare, id)}
              prefetch={false}
              replace
              onNavigate={(event) => {
                event.preventDefault();
                show(id);
              }}
              aria-current={view === id ? "page" : undefined}
              className={cn(
                "grid place-items-center rounded-lg px-1 whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring sm:px-4 tiny:text-xs",
                "aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:shadow-sm dark:aria-[current=page]:bg-input",
              )}
            >
              {viewName(id, range.kind)}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex min-w-0 items-center gap-2 text-sm text-muted-foreground max-sm:hidden">
          <span className="truncate max-xl:hidden">
            {comparison ? `So với ${comparison.label}` : null}
          </span>
          {pending ? (
            <Loader2 aria-hidden className="size-4 shrink-0 animate-spin" />
          ) : null}
          <Select
            value={picked.mode}
            onValueChange={(mode) => go(href(range.query, mode as CompareMode))}
          >
            <SelectTrigger aria-label="So sánh với" className="w-36">
              {/* The name itself: Radix finds it only after the page is taken over. */}
              <SelectValue>{picked.name}</SelectValue>
            </SelectTrigger>
            <SelectContent align="end">
              {modes.map(({ mode, name }) => (
                <SelectItem key={mode} value={mode}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </>
  );
}

export function ReportBarSkeleton() {
  return (
    <div className="-mx-(--gutter) flex items-center gap-3 border-b border-border/70 px-(--gutter) py-2 sm:py-2.5">
      <Skeleton className="h-10 rounded-xl max-sm:flex-1 sm:w-110 pointer-coarse:h-11" />
      <Skeleton className="ml-auto h-9 w-36 max-sm:hidden pointer-coarse:h-11" />
    </div>
  );
}

/** One day has no days to compare: its part lists the entries. */
const viewName = (part: ReportViewId, kind?: ReportRange["kind"]): string =>
  part === "ngay" && kind === "day"
    ? "Từng khoản"
    : REPORT_VIEWS.find(({ id }) => id === part)!.name;

/** The placeholder of the part that the address names, while the report loads. */
export function PartSkeleton({
  parts,
  oneDay,
}: {
  parts: Record<ReportViewId, ReactNode>;
  /** In place of the days when the address asks for one of them. */
  oneDay: ReactNode;
}) {
  const params = useSearchParams();
  const view = parseView(params.get("view"));
  return view === "ngay" && params.has("date") ? oneDay : parts[view];
}

/** One part of the report. The others stay on the page, hidden: paper shows them all. */
export function ReportSection({
  part,
  kind,
  children,
}: {
  part: ReportViewId;
  /** Of the period, for a part that is called otherwise in a short one. */
  kind?: ReportRange["kind"];
  children: ReactNode;
}) {
  const shown = parseView(useSearchParams().get("view")) === part;
  const name = viewName(part, kind);
  return (
    <section
      aria-label={name}
      className={cn("space-y-3 sm:space-y-4", !shown && "hidden print:block")}
    >
      <h2 className="hidden font-display text-xl font-semibold print:block">
        {name}
      </h2>
      {children}
    </section>
  );
}
