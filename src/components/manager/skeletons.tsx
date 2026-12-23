import type { ReactNode } from "react";

import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * Placeholders shaped like the content they stand for, so that a screen does
 * not jump when its data arrives. The grey blocks wait a moment before they
 * appear, so a fast screen does not flash. Use them as <Suspense> fallbacks.
 */

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "animate-skeleton rounded-md bg-muted motion-reduce:animate-none",
        className,
      )}
    />
  );
}

/**
 * Announces the wait once for a group of placeholders, and explains it when it
 * takes long (NFR-10). The note is plain CSS and a plain link, because on a
 * slow network the placeholders are there before any JavaScript.
 */
export function Loading({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">Đang tải dữ liệu...</span>
      {children}
      {/* Fixed, so nothing moves; notes of several groups cover each other. */}
      <div className="fixed inset-x-4 bottom-[calc(var(--tab-bar)+1rem)] z-30 mx-auto flex w-fit animate-slow-note items-center gap-3 rounded-full border bg-popover px-4 py-2 text-sm text-popover-foreground shadow-lg print:hidden">
        <span>Mạng chậm, vẫn đang tải...</span>
        <a href="" className="py-1 font-medium underline underline-offset-4">
          Tải lại
        </a>
      </div>
    </div>
  );
}

const times = (count: number) => Array.from({ length: count }, (_, i) => i);

/** Same box as StatTile. */
export function StatTilesSkeleton({
  count,
  className,
  hint = "h-4",
}: {
  count: number;
  /** The grid classes of the real tiles. */
  className?: string;
  /** Height of the line under the figure: "h-8" for two lines, null for none. */
  hint?: string | null;
}) {
  return (
    <div className={cn("grid gap-3 sm:gap-4", className)}>
      {times(count).map((i) => (
        <div key={i} className="panel p-4">
          <Skeleton className="h-5 w-28 max-w-full" />
          <Skeleton className="mt-1 h-8 w-36 max-w-full" />
          {hint ? (
            <Skeleton className={cn("mt-1 w-24 max-w-full", hint)} />
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function CardSkeleton({
  className,
  bodyClassName = "h-40",
  description = false,
}: {
  className?: string;
  /** Height of the content, e.g. "h-64" for a chart. */
  bodyClassName?: string;
  /** The card has a line under its title. */
  description?: boolean;
}) {
  return (
    <Card className={className}>
      <CardHeader>
        <Skeleton className="h-5 w-40" />
        {description ? <Skeleton className="h-5 w-28" /> : null}
      </CardHeader>
      <CardContent>
        <Skeleton className={bodyClassName} />
      </CardContent>
    </Card>
  );
}

/** Search box, filter and line for messages above a list of records. */
export function ListToolsSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("flex gap-2", className)}>
      <Skeleton className="h-9 sm:flex-1 pointer-coarse:h-11" />
      <Skeleton className="h-9 sm:w-48 pointer-coarse:h-11" />
    </div>
  );
}

/** Same box as DataTable: rows on a wide screen, blocks on a phone. */
export function TableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="@container/table overflow-hidden panel">
      <div className="h-10 border-b bg-muted/40 stacked:h-14" />
      {times(rows).map((i) => (
        <div key={i} className="flex gap-6 border-b p-3 last:border-0">
          <Skeleton className="h-9 w-20 stacked:hidden" />
          <Skeleton className="h-9 flex-1 stacked:h-20" />
          <Skeleton className="h-9 w-24 stacked:h-5" />
        </div>
      ))}
    </div>
  );
}
