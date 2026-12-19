"use client";

import { Printer } from "lucide-react";
import { useSearchParams } from "next/navigation";

import { ExportDialog } from "@/components/finance/report/export-dialog";
import { Button } from "@/components/ui/button";
import { todayInResort } from "@/lib/finance/period";
import { parseCompare, parseRange } from "@/lib/finance/range";

/** Excel file of a period, and printing (or saving as PDF). */
export function ReportActions() {
  const params = Object.fromEntries(useSearchParams());
  const today = todayInResort();
  return (
    <div className="flex shrink-0 gap-2 print:hidden">
      <ExportDialog
        shown={parseRange(params, today)}
        compare={parseCompare(params)}
        today={today}
      />
      <Button
        variant="outline"
        className="max-sm:w-11 max-sm:px-0"
        onClick={() => window.print()}
      >
        <Printer aria-hidden />
        <span className="max-sm:sr-only">In / PDF</span>
      </Button>
    </div>
  );
}
