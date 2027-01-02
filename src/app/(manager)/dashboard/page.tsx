import type { Metadata } from "next";
import { Suspense } from "react";

import { AttentionCard } from "@/components/dashboard/attention-card";
import { BalancesCard } from "@/components/dashboard/balances-card";
import {
  MethodsCard,
  TrendCard,
} from "@/components/dashboard/finance-overview";
import { PayrollCard } from "@/components/dashboard/payroll-card";
import {
  ResultBoard,
  ResultBoardSkeleton,
} from "@/components/dashboard/result-board";
import { Welcome, WelcomeSkeleton } from "@/components/dashboard/welcome";
import { CardSkeleton } from "@/components/manager/skeletons";
import { FestiveHero } from "@/festive/components/festive-parts";
import type { MonthSearchParams } from "@/lib/finance/read-period";

export const metadata: Metadata = { title: "Tổng quan · Retreat Tây Ninh" };

/** Places in the lower grid: two columns on a tablet, three on a wide screen. */
const WIDE = "md:col-span-2";
const LAST = "md:col-span-2 xl:col-span-1";
const FULL = "md:col-span-2 xl:col-span-3";

/**
 * Each card loads on its own, so a slow one never holds up the others. The period in the
 * address is that of every card that has one; what waits and what lies in the funds is of now.
 */
export default function DashboardPage({
  searchParams,
}: {
  searchParams: MonthSearchParams;
}) {
  return (
    <>
      <h1 className="sr-only">Tổng quan</h1>
      <FestiveHero />
      <Suspense fallback={<WelcomeSkeleton />}>
        <Welcome />
      </Suspense>

      <Suspense fallback={<ResultBoardSkeleton />}>
        <ResultBoard searchParams={searchParams} />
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
          <TrendCard searchParams={searchParams} className={WIDE} />
        </Suspense>
        <Suspense fallback={<CardSkeleton bodyClassName="h-67" description />}>
          <BalancesCard />
        </Suspense>
        <Suspense
          fallback={
            <CardSkeleton
              className="xl:col-span-2"
              bodyClassName="h-64.5"
              description
            />
          }
        >
          <MethodsCard searchParams={searchParams} className="xl:col-span-2" />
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
          <PayrollCard searchParams={searchParams} className={FULL} />
        </Suspense>
      </div>
    </>
  );
}
