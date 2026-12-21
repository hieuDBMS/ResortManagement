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
import { getRequests } from "@/lib/purchasing/data";

export const metadata: Metadata = {
  title: "Đề xuất mua hàng · ResortManagement",
};

export default function PurchasingPage() {
  return (
    <>
      <PageHeader
        title="Đề xuất mua hàng"
        description="Dán link hoặc danh sách cần mua, gửi quản lý duyệt."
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
  const [requests, catalogs] = await Promise.all([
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
    />
  );
}
