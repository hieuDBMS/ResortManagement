import type { Metadata } from "next";
import { Suspense } from "react";

import { BalancesCard } from "@/components/dashboard/balances-card";
import {
  FinanceOverview,
  FinanceOverviewSkeleton,
} from "@/components/dashboard/finance-overview";
import {
  ArrivalsCard,
  LowStockCard,
  RoomStatusCard,
} from "@/components/dashboard/operations-cards";
import { UnpaidExpensesCard } from "@/components/dashboard/unpaid-expenses-card";
import { PageHeader } from "@/components/manager/page-header";
import { CardSkeleton } from "@/components/manager/skeletons";

export const metadata: Metadata = { title: "Tổng quan · ResortManagement" };

/** Each card loads on its own, so a slow one never holds up the others. */
export default function DashboardPage() {
  return (
    <>
      <PageHeader
        title="Tổng quan"
        description="Tình hình resort hôm nay. Số liệu thu chi lấy từ sổ thu chi, tính từ đầu tháng; phòng, đặt phòng và kho vẫn là dữ liệu mẫu."
      />

      <Suspense fallback={<FinanceOverviewSkeleton />}>
        <FinanceOverview />
      </Suspense>

      <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <RoomStatusCard />
        <ArrivalsCard />
        <Suspense fallback={<CardSkeleton />}>
          <UnpaidExpensesCard />
        </Suspense>
        <Suspense
          fallback={<CardSkeleton className="lg:col-span-2 xl:col-span-2" />}
        >
          <BalancesCard />
        </Suspense>
        <LowStockCard />
      </div>
    </>
  );
}
