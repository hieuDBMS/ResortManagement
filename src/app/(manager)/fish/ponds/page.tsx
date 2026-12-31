import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { LoadError } from "@/components/finance/load-error";
import { FinanceReadersOnly } from "@/components/manager/no-access";
import { PageHeader } from "@/components/manager/page-header";
import { Loading, PanelSkeleton } from "@/components/manager/skeletons";
import { PondsView } from "@/components/ponds/ponds-view";
import { getCurrentUser } from "@/lib/auth";
import { getHour, getToday } from "@/lib/finance/data";
import { can } from "@/lib/permissions";
import { getFarm, getLotSales } from "@/lib/ponds/data";
import { farmViews } from "@/lib/ponds/view";

export const metadata: Metadata = { title: "Nuôi cá · Retreat Tây Ninh" };

export default function PondsPage() {
  return (
    <>
      <PageHeader
        title="Nuôi cá"
        description="Mỗi ao một vụ: việc hôm nay, nước, thức ăn, cỡ cá và giá thành."
      />
      <Suspense
        fallback={
          <Loading className="space-y-4">
            <PanelSkeleton feature className="h-42.5 sm:h-26" />
            <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              <PanelSkeleton lines={3} className="h-96" />
              <PanelSkeleton lines={3} className="h-96" />
            </div>
          </Loading>
        }
      >
        <PondsContent />
      </Suspense>
    </>
  );
}

async function PondsContent() {
  await prefetch();
  const [farm, lots, user, today, hour] = await Promise.all([
    getFarm(),
    getLotSales(),
    getCurrentUser(),
    getToday(),
    getHour(),
  ]);
  if (!can(user.role, "readFinance")) return <FinanceReadersOnly />;
  if (farm.error !== null) {
    return <LoadError title="Chưa đọc được các ao nuôi" message={farm.error} />;
  }
  return (
    <PondsView
      {...farmViews(farm.data, { today, hour, lots })}
      today={today}
      canWrite={user.isManager}
    />
  );
}
