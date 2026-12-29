import type { Metadata } from "next";
import { Suspense } from "react";

import { AttentionCard } from "@/components/dashboard/attention-card";
import { BalancesCard } from "@/components/dashboard/balances-card";
import { DepartmentCard } from "@/components/dashboard/department-card";
import {
  FinanceOverview,
  FinanceOverviewSkeleton,
  MethodsCard,
  SpendingCard,
  TrendCard,
} from "@/components/dashboard/finance-overview";
import { PayrollCard } from "@/components/dashboard/payroll-card";
import { Welcome, WelcomeSkeleton } from "@/components/dashboard/welcome";
import { CardSkeleton } from "@/components/manager/skeletons";
import { FestiveHero } from "@/festive/components/festive-parts";

export const metadata: Metadata = { title: "Tổng quan · Retreat Tây Ninh" };

/** Places in the lower grid: two columns on a tablet, three on a wide screen. */
const WIDE = "md:col-span-2";
const LAST = "md:col-span-2 xl:col-span-1";
const FULL = "md:col-span-2 xl:col-span-3";

/** Each card loads on its own, so a slow one never holds up the others. */
export default function DashboardPage() {
  return (
    <>
      <h1 className="sr-only">Tổng quan</h1>
      <FestiveHero />
      <Suspense fallback={<WelcomeSkeleton />}>
        <Welcome />
      </Suspense>

      <Suspense fallback={<FinanceOverviewSkeleton />}>
        <FinanceOverview />
      </Suspense>

      <div className="mt-3 grid gap-3 sm:mt-4 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
        <AttentionCard className={LAST} />
        <Suspense
          fallback={
            <CardSkeleton
              className={WIDE}
              bodyClassName="h-92 sm:h-82"
              description
            />
          }
        >
          <TrendCard className={WIDE} />
        </Suspense>
        <Suspense fallback={<CardSkeleton bodyClassName="h-67" description />}>
          <BalancesCard />
        </Suspense>
        <Suspense
          fallback={<CardSkeleton bodyClassName="h-64.5" description />}
        >
          <MethodsCard />
        </Suspense>
        <Suspense
          fallback={
            <CardSkeleton className={LAST} bodyClassName="h-78" description />
          }
        >
          <SpendingCard className={LAST} />
        </Suspense>
        <Suspense
          fallback={
            <CardSkeleton
              className={FULL}
              bodyClassName="h-201 md:h-185"
              description
            />
          }
        >
          <DepartmentCard className={FULL} />
        </Suspense>
        {/* The last one: it leaves no gap for who may not read pay (FR-D13). */}
        <Suspense
          fallback={
            <CardSkeleton
              className={FULL}
              bodyClassName="h-141 md:h-105 xl:h-65"
              description
            />
          }
        >
          <PayrollCard className={FULL} />
        </Suspense>
      </div>
    </>
  );
}
