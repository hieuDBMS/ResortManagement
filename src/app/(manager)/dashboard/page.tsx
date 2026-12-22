import type { Metadata } from "next";
import { Suspense } from "react";

import { AttendanceCard } from "@/components/dashboard/attendance-card";
import { BalancesCard } from "@/components/dashboard/balances-card";
import {
  FinanceOverview,
  FinanceOverviewSkeleton,
} from "@/components/dashboard/finance-overview";
import { LowStockCard } from "@/components/dashboard/low-stock-card";
import { PendingRequestsCard } from "@/components/dashboard/pending-requests-card";
import { UnpaidExpensesCard } from "@/components/dashboard/unpaid-expenses-card";
import { PageHeader } from "@/components/manager/page-header";
import { CardSkeleton } from "@/components/manager/skeletons";
import { FestiveHero } from "@/festive/components/festive-parts";

export const metadata: Metadata = { title: "Tổng quan · Retreat Tây Ninh" };

/** Each card loads on its own, so a slow one never holds up the others. */
export default function DashboardPage() {
  return (
    <>
      <FestiveHero />
      <PageHeader
        title="Tổng quan"
        description="Thu chi từ đầu tháng đến hôm nay, hàng trong kho và công việc cần chú ý."
      />

      <Suspense fallback={<FinanceOverviewSkeleton />}>
        <FinanceOverview />
      </Suspense>

      <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Suspense fallback={<CardSkeleton bodyClassName="h-12" />}>
          <UnpaidExpensesCard />
        </Suspense>
        <Suspense
          fallback={
            <CardSkeleton
              className="lg:col-span-2 xl:col-span-2"
              bodyClassName="h-80"
            />
          }
        >
          <BalancesCard />
        </Suspense>
        <Suspense
          fallback={
            <CardSkeleton
              className="lg:col-span-2 xl:col-span-3"
              bodyClassName="h-24"
            />
          }
        >
          <LowStockCard />
        </Suspense>
        <Suspense
          fallback={
            <CardSkeleton
              className="lg:col-span-2 xl:col-span-3"
              bodyClassName="h-12"
            />
          }
        >
          <PendingRequestsCard />
        </Suspense>
        <Suspense
          fallback={
            <CardSkeleton
              className="lg:col-span-2 xl:col-span-3"
              bodyClassName="h-6"
            />
          }
        >
          <AttendanceCard />
        </Suspense>
      </div>
    </>
  );
}
