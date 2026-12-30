"use client";

import { Printer } from "lucide-react";
import { useSearchParams } from "next/navigation";

import { useBook } from "@/components/finance/book";
import { ExportDialog } from "@/components/finance/report/export-dialog";
import { NavLink } from "@/components/manager/nav-link";
import { Button } from "@/components/ui/button";
import { paperPath } from "@/lib/finance/books";
import { todayInResort } from "@/lib/finance/period";
import {
  isSheetPeriod,
  parseCompare,
  parseRange,
  reportQuery,
} from "@/lib/finance/range";

/**
 * Excel file of a period, and printing (or saving as PDF): in the dialog on a phone. A day
 * or a week has a sheet of its own for paper (FR-D12); longer ones print the screen.
 */
export function ReportActions() {
  const params = Object.fromEntries(useSearchParams());
  const book = useBook();
  const today = todayInResort();
  const shown = parseRange(params, today);
  const compare = parseCompare(params);
  return (
    <div className="flex shrink-0 gap-2 group-has-data-no-access/report:hidden print:hidden">
      <ExportDialog shown={shown} compare={compare} today={today} />
      {isSheetPeriod(shown) ? (
        <Button asChild variant="outline" className="max-sm:hidden">
          <NavLink
            href={`${paperPath(book)}?${reportQuery(shown.query, compare)}`}
          >
            <Printer aria-hidden />
            In / PDF
          </NavLink>
        </Button>
      ) : (
        <Button
          variant="outline"
          className="max-sm:hidden"
          onClick={() => window.print()}
        >
          <Printer aria-hidden />
          In / PDF
        </Button>
      )}
    </div>
  );
}
