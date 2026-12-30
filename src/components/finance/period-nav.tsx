"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useSearchParams } from "next/navigation";

import { NavIcon, NavLink, NavPending } from "@/components/manager/nav-link";
import { Skeleton } from "@/components/manager/skeletons";
import { Button } from "@/components/ui/button";
import { parsePeriod, todayInResort } from "@/lib/finance/period";

/**
 * Previous / next month links for a finance screen. It reads the URL in the
 * browser, so it is there at once when the user changes screen or month. The
 * first load still needs a <Suspense> around it, as useSearchParams() does.
 */
export function PeriodNav({
  basePath,
  keep = [],
}: {
  basePath: string;
  /** Other search params that stay when the month changes. */
  keep?: string[];
}) {
  const params = useSearchParams();
  const month = params.get("month") ?? undefined;
  const kept = keep.flatMap((name) => {
    const value = params.get(name);
    return value ? [`${name}=${encodeURIComponent(value)}`] : [];
  });
  const today = todayInResort();
  const period = parsePeriod(month, today);
  const href = (key: string) =>
    `${basePath}?${[`month=${key}`, ...kept].join("&")}`;
  return (
    <nav aria-label="Chọn tháng" className="flex items-center gap-1">
      <Button asChild variant="outline" size="icon">
        <NavLink href={href(period.prev)} aria-label="Tháng trước">
          <NavIcon icon={ChevronLeft} />
        </NavLink>
      </Button>
      <span
        className="min-w-32 text-center text-sm font-medium max-sm:min-w-0 max-sm:flex-1"
        aria-live="polite"
      >
        <span key={period.key} className="inline-block settle">
          {period.label}
        </span>
      </span>
      <Button asChild variant="outline" size="icon">
        <NavLink href={href(period.next)} aria-label="Tháng sau">
          <NavIcon icon={ChevronRight} />
        </NavLink>
      </Button>
      {period.key !== today.slice(0, 7) ? (
        <Button asChild variant="ghost" size="sm" className="max-sm:px-2">
          <NavLink
            href={kept.length > 0 ? `${basePath}?${kept.join("&")}` : basePath}
          >
            Tháng này
            <NavPending />
          </NavLink>
        </Button>
      ) : null}
    </nav>
  );
}

export function PeriodNavSkeleton() {
  return <Skeleton className="h-9 w-full sm:w-52 pointer-coarse:h-11" />;
}
