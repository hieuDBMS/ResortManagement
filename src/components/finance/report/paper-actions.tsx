"use client";

import { ArrowLeft, Download, Loader2, Printer } from "lucide-react";
import { useState } from "react";

import { useBook } from "@/components/finance/book";
import { NavLink } from "@/components/manager/nav-link";
import { Button } from "@/components/ui/button";
import { downloadReport } from "@/lib/finance/export-client";

/** Above the report on paper: back to the screen, the Excel file, and printing. */
export function PaperActions({
  backHref,
  query,
  fileName,
}: {
  backHref: string;
  /** Query string of the report, for the Excel file. */
  query: string;
  /** What a phone or a browser calls the PDF. */
  fileName: string;
}) {
  const book = useBook();
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<string>();

  function print() {
    // The title of the page is the name of the PDF.
    const { title } = document;
    document.title = fileName;
    window.addEventListener(
      "afterprint",
      () => {
        document.title = title;
      },
      { once: true },
    );
    window.print();
  }

  return (
    <div className="mb-4 space-y-2 print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" className="-ml-2 px-2">
          <NavLink href={backHref}>
            <ArrowLeft aria-hidden />
            Báo cáo
          </NavLink>
        </Button>
        <span className="flex-1" />
        <Button
          variant="outline"
          disabled={working}
          onClick={async () => {
            setWorking(true);
            setProblem(await downloadReport(book, query));
            setWorking(false);
          }}
        >
          {working ? (
            <Loader2 aria-hidden className="animate-spin" />
          ) : (
            <Download aria-hidden />
          )}
          Excel
        </Button>
        <Button onClick={print} aria-label="In / lưu PDF">
          <Printer aria-hidden />
          <span>
            In<span className="tiny:hidden"> / lưu PDF</span>
          </span>
        </Button>
      </div>
      {problem ? (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
