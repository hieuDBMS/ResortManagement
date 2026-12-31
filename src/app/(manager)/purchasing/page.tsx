import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { LoadError } from "@/components/finance/load-error";
import { PageHeader } from "@/components/manager/page-header";
import {
  ControlSkeleton,
  Loading,
  TableSkeleton,
  TabsSkeleton,
} from "@/components/manager/skeletons";
import { RequestsView } from "@/components/purchasing/requests-view";
import { getCurrentUser } from "@/lib/auth";
import { getDepartments } from "@/lib/finance/data";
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
            <ControlSkeleton />
            <TabsSkeleton className="w-full max-w-md" />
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
  const [requests, departments, user] = await Promise.all([
    getRequests(),
    getDepartments(),
    getCurrentUser(),
  ]);
  if (requests.error !== null || departments.error !== null) {
    return (
      <LoadError
        title="Chưa đọc được đề xuất mua hàng"
        message={(requests.error ?? departments.error)!}
      />
    );
  }
  return (
    <RequestsView
      rows={requests.data}
      catalogs={{ departments: departments.data }}
      canRequest={can(user.role, "requestPurchases")}
    />
  );
}
