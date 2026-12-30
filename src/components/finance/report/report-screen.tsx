import { Suspense } from "react";

import { ReportActions } from "@/components/finance/report/report-actions";
import {
  ReportBar,
  ReportBarSkeleton,
} from "@/components/finance/report/report-bar";
import {
  ReportPeriod,
  ReportPeriodSkeleton,
} from "@/components/finance/report/report-period";
import {
  ReportSkeleton,
  ReportView,
} from "@/components/finance/report/report-view";
import { PageHeader } from "@/components/manager/page-header";
import { Skeleton } from "@/components/manager/skeletons";
import { BOOKS, type FinanceBook } from "@/lib/finance/books";
import type { MonthSearchParams } from "@/lib/finance/read-period";

/** The finance report of one book (FR-D05). */
export function ReportScreen({
  book,
  searchParams,
}: {
  book: FinanceBook;
  searchParams: MonthSearchParams;
}) {
  const { title, description } = BOOKS[book].report;
  return (
    <div className="group/report">
      <PageHeader title={title} description={description}>
        <Suspense
          fallback={
            <>
              <ReportPeriodSkeleton />
              <Skeleton className="h-9 w-22 sm:w-54 pointer-coarse:h-11" />
            </>
          }
        >
          <ReportPeriod />
          <ReportActions />
        </Suspense>
      </PageHeader>
      <Suspense fallback={<ReportBarSkeleton />}>
        <ReportBar />
      </Suspense>
      <Suspense fallback={<ReportSkeleton />}>
        <ReportView book={book} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
