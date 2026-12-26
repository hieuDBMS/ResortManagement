import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { LoadError } from "@/components/finance/load-error";
import { PaperActions } from "@/components/finance/report/paper-actions";
import { PeriodPaper } from "@/components/finance/report/period-paper";
import { FinanceReadersOnly } from "@/components/manager/no-access";
import { Loading, Skeleton } from "@/components/manager/skeletons";
import { getCurrentUser } from "@/lib/auth";
import { loadReportParts } from "@/lib/finance/period-sheet-data";
import { parseCompare, REPORT_PATH, reportQuery } from "@/lib/finance/range";
import { readRange, type MonthSearchParams } from "@/lib/finance/read-period";
import { can } from "@/lib/permissions";

export const metadata: Metadata = {
  title: "Báo cáo ngày, tuần · Retreat Tây Ninh",
};

type Props = { searchParams: MonthSearchParams };

/** The report of one day or one week, laid out for a sheet of A4 (FR-D12). */
export default function SheetPage({ searchParams }: Props) {
  return (
    <div className="mx-auto max-w-4xl print:max-w-none">
      <h1 className="sr-only">Báo cáo ngày, tuần</h1>
      <Suspense fallback={<PaperSkeleton />}>
        <SheetContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SheetContent({ searchParams }: Props) {
  const [{ range, comparison, today }, user, params] = await Promise.all([
    readRange(searchParams),
    getCurrentUser(),
    searchParams,
  ]);
  if (!can(user.role, "readFinance")) return <FinanceReadersOnly />;
  const query = reportQuery(range.query, parseCompare(params));
  const { data, error } = await loadReportParts(range, comparison, today);
  if (error !== null) return <LoadError message={error} />;
  // A month or longer is read on the screen of the report.
  if (!data.sheet) redirect(`${REPORT_PATH}?${query}`);
  return (
    <>
      <PaperActions
        backHref={`${REPORT_PATH}?${query}`}
        query={query}
        fileName={data.sheet.title.replaceAll("/", "-")}
      />
      <PeriodPaper sheet={data.sheet} today={today} />
    </>
  );
}

function PaperSkeleton() {
  return (
    <Loading>
      <div className="mb-4 flex justify-end gap-2">
        <Skeleton className="h-9 w-24 pointer-coarse:h-11" />
        <Skeleton className="h-9 w-34 pointer-coarse:h-11" />
      </div>
      <Skeleton className="h-[80svh]" />
    </Loading>
  );
}
