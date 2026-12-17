import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import type { Period } from "@/lib/finance/period";

/** Previous / next month links for a finance screen (`?month=YYYY-MM`). */
export function PeriodNav({
  period,
  basePath,
  currentKey,
}: {
  period: Period;
  basePath: string;
  /** The month of today; "Tháng này" is shown when another month is open. */
  currentKey: string;
}) {
  const href = (key: string) => `${basePath}?month=${key}`;
  return (
    <nav aria-label="Chọn tháng" className="flex items-center gap-1">
      <Button asChild variant="outline" size="icon">
        <Link href={href(period.prev)} aria-label="Tháng trước">
          <ChevronLeft aria-hidden />
        </Link>
      </Button>
      <span
        className="min-w-32 text-center text-sm font-medium"
        aria-live="polite"
      >
        {period.label}
      </span>
      <Button asChild variant="outline" size="icon">
        <Link href={href(period.next)} aria-label="Tháng sau">
          <ChevronRight aria-hidden />
        </Link>
      </Button>
      {period.key !== currentKey ? (
        <Button asChild variant="ghost" size="sm">
          <Link href={basePath}>Tháng này</Link>
        </Button>
      ) : null}
    </nav>
  );
}
