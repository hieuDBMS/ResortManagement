import type { Metadata } from "next";
import { Suspense } from "react";

import { ReportActions } from "@/components/finance/report/report-actions";
import {
  ReportToolbar,
  ReportToolbarSkeleton,
} from "@/components/finance/report/report-toolbar";
import {
  ReportSkeleton,
  ReportView,
} from "@/components/finance/report/report-view";
import { PageHeader } from "@/components/manager/page-header";
import { Skeleton } from "@/components/manager/skeletons";
import type { MonthSearchParams } from "@/lib/finance/read-period";

export const metadata: Metadata = {
  title: "Báo cáo thu chi · ResortManagement",
};

export default function ReportsPage({
  searchParams,
}: {
  searchParams: MonthSearchParams;
}) {
  return (
    <>
      <PageHeader
        title="Báo cáo thu chi"
        description="Tính từ các khoản thu và các khoản đã chi."
      >
        <Suspense fallback={<Skeleton className="h-9 w-60" />}>
          <ReportActions />
        </Suspense>
      </PageHeader>
      <div className="space-y-4">
        <Suspense fallback={<ReportToolbarSkeleton />}>
          <ReportToolbar />
        </Suspense>
        <Suspense fallback={<ReportSkeleton />}>
          <ReportView searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}
