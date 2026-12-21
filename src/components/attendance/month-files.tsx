"use client";

import { FileSpreadsheet, Loader2, Printer } from "lucide-react";
import { useState } from "react";

import { NavIcon, NavLink } from "@/components/manager/nav-link";
import { Button } from "@/components/ui/button";
import { downloadFile } from "@/lib/finance/export-client";

/** The month as an Excel file or on paper (FR-H09): always what is saved. */
export function MonthFiles({
  month,
  unsaved = 0,
}: {
  month: string;
  unsaved?: number;
}) {
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        disabled={pending || unsaved > 0}
        onClick={async () => {
          setPending(true);
          setError(undefined);
          setError(
            await downloadFile(
              `/attendance/export?month=${month}`,
              `bang-cham-cong_${month}.xlsx`,
            ),
          );
          setPending(false);
        }}
      >
        {pending ? (
          <Loader2 aria-hidden className="animate-spin" />
        ) : (
          <FileSpreadsheet aria-hidden />
        )}
        Xuất Excel
      </Button>
      {unsaved > 0 ? (
        <Button variant="outline" disabled>
          <Printer aria-hidden />
          In bảng công
        </Button>
      ) : (
        <Button asChild variant="outline">
          <NavLink href={`/attendance/print?month=${month}`}>
            <NavIcon icon={Printer} />
            In bảng công
          </NavLink>
        </Button>
      )}
      {error ? (
        <p role="alert" className="basis-full text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </>
  );
}
