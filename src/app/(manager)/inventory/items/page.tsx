import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { LoadError } from "@/components/finance/load-error";
import { ItemsView } from "@/components/inventory/items-view";
import { PageHeader } from "@/components/manager/page-header";
import {
  ListToolsSkeleton,
  Loading,
  Skeleton,
  TableSkeleton,
} from "@/components/manager/skeletons";
import { getCurrentUser } from "@/lib/auth";
import { getDocumentCatalogs } from "@/lib/inventory/screen";

export const metadata: Metadata = { title: "Mặt hàng · ResortManagement" };

export default function ItemsPage() {
  return (
    <>
      <PageHeader
        title="Mặt hàng"
        description="Danh mục hàng trong kho: đơn vị, quy đổi, mức tối thiểu và hạn sử dụng."
      />
      <Suspense
        fallback={
          <Loading className="space-y-4">
            <div className="space-y-2">
              <ListToolsSkeleton className="flex-col sm:flex-row" />
              {/* The two buttons below the filter on a phone. */}
              <Skeleton className="h-9 sm:hidden pointer-coarse:h-11" />
            </div>
            <TableSkeleton />
          </Loading>
        }
      >
        <ItemsContent />
      </Suspense>
    </>
  );
}

async function ItemsContent() {
  await prefetch();
  const [catalogs, user] = await Promise.all([
    getDocumentCatalogs(),
    getCurrentUser(),
  ]);
  if (catalogs.error !== null) {
    return (
      <LoadError title="Chưa đọc được dữ liệu kho" message={catalogs.error} />
    );
  }
  return <ItemsView catalogs={catalogs.data} canEdit={user.isManager} />;
}
