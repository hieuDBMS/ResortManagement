import type { Metadata } from "next";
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
import type { MonthSearchParams } from "@/lib/finance/read-period";

export const metadata: Metadata = {
  title: "Báo cáo thu chi · Retreat Tây Ninh",
};

export default function ReportsPage({
  searchParams,
}: {
  searchParams: MonthSearchParams;
}) {
  return (
    <div className="group/report">
      <PageHeader
        title="Báo cáo thu chi"
        description="Tính từ các khoản thu và các khoản đã chi."
      >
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
        <ReportView searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
