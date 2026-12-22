import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { LoadError } from "@/components/finance/load-error";
import { PageHeader } from "@/components/manager/page-header";
import {
  Loading,
  Skeleton,
  TableSkeleton,
} from "@/components/manager/skeletons";
import { RequestsView } from "@/components/purchasing/requests-view";
import { getCurrentUser } from "@/lib/auth";
import { getCatalogs } from "@/lib/finance/data";
import { can } from "@/lib/permissions";
import { getRequests } from "@/lib/purchasing/data";

export const metadata: Metadata = {
  title: "Đề xuất mua hàng · Retreat Tây Ninh",
};

export default function PurchasingPage() {
  return (
    <>
      <PageHeader
        title="Đề xuất mua hàng"
        description="Những món cần mua, đang chờ duyệt và đã duyệt."
      />
      <Suspense
        fallback={
          <Loading className="space-y-3">
            <Skeleton className="h-9 pointer-coarse:h-11" />
            <Skeleton className="h-9 w-full max-w-md pointer-coarse:h-11" />
            <div className="-mt-2 mb-2 h-5" />
            <TableSkeleton />
          </Loading>
        }
      >
        <PurchasingContent />
      </Suspense>
    </>
  );
}

async function PurchasingContent() {
  await prefetch();
  const [requests, catalogs, user] = await Promise.all([
    getRequests(),
    getCatalogs(),
    getCurrentUser(),
  ]);
  if (requests.error !== null || catalogs.error !== null) {
    return (
      <LoadError
        title="Chưa đọc được đề xuất mua hàng"
        message={(requests.error ?? catalogs.error)!}
      />
    );
  }
  return (
    <RequestsView
      rows={requests.data}
      catalogs={{ departments: catalogs.data.departments }}
      canRequest={can(user.role, "requestPurchases")}
    />
  );
}
