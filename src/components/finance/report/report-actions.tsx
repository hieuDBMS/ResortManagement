"use client";

import { Download, Printer } from "lucide-react";
import { useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";

/** Excel file of the period on screen, and printing (or saving as PDF). */
export function ReportActions() {
  const query = useSearchParams().toString();
  return (
    <div className="flex gap-2 print:hidden">
      <Button asChild variant="outline">
        {/* A plain link: the answer is a file, not a page to prefetch. */}
        <a href={`/finance/reports/export${query ? `?${query}` : ""}`} download>
          <Download aria-hidden />
          Xuất Excel
        </a>
      </Button>
      <Button variant="outline" onClick={() => window.print()}>
        <Printer aria-hidden />
        In / PDF
      </Button>
    </div>
  );
}
