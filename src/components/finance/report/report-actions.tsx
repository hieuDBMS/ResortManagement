"use client";

import { Printer } from "lucide-react";
import { useSearchParams } from "next/navigation";

import { ExportDialog } from "@/components/finance/report/export-dialog";
import { Button } from "@/components/ui/button";
import { todayInResort } from "@/lib/finance/period";
import { parseCompare, parseRange } from "@/lib/finance/range";

/** Excel file of a period, and printing (or saving as PDF): in the dialog on a phone. */
export function ReportActions() {
  const params = Object.fromEntries(useSearchParams());
  const today = todayInResort();
  return (
    <div className="flex shrink-0 gap-2 group-has-data-no-access/report:hidden print:hidden">
      <ExportDialog
        shown={parseRange(params, today)}
        compare={parseCompare(params)}
        today={today}
      />
      <Button
        variant="outline"
        className="max-sm:hidden"
        onClick={() => window.print()}
      >
        <Printer aria-hidden />
        In / PDF
      </Button>
    </div>
  );
}
