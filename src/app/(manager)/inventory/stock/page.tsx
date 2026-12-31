import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { LoadError } from "@/components/finance/load-error";
import { StockView } from "@/components/inventory/stock-view";
import { PageHeader } from "@/components/manager/page-header";
import {
  ListToolsSkeleton,
  Loading,
  PanelSkeleton,
  StatTilesSkeleton,
  TableSkeleton,
  TabsSkeleton,
} from "@/components/manager/skeletons";
import { getCurrentUser } from "@/lib/auth";
import { getDocumentCatalogs } from "@/lib/inventory/screen";

export const metadata: Metadata = { title: "Tồn kho · Retreat Tây Ninh" };

export default function StockPage() {
  return (
    <>
      <PageHeader
        title="Tồn kho"
        description="Hàng còn trong từng kho, hàng cần mua và hàng sắp hết hạn."
      />
      <Suspense fallback={<StockSkeleton />}>
        <StockContent />
      </Suspense>
    </>
  );
}

function StockSkeleton() {
  return (
    <Loading className="space-y-4">
      <div className="grid grid-cols-2 gap-3 max-md:hidden lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <PanelSkeleton key={i} small className="h-15.5 sm:h-18.5" />
        ))}
      </div>
      <StatTilesSkeleton
        count={4}
        className="grid-cols-2 xl:grid-cols-4"
        hint="h-4"
      />
      <div className="space-y-3">
        <ListToolsSkeleton className="flex-col sm:flex-row" />
        <TabsSkeleton />
        <TableSkeleton />
      </div>
    </Loading>
  );
}

async function StockContent() {
  await prefetch(); // Query only when the user heads here, not for every link.
  const [catalogs, user] = await Promise.all([
    getDocumentCatalogs(),
    getCurrentUser(),
  ]);
  if (catalogs.error !== null) {
    return (
      <LoadError title="Chưa đọc được dữ liệu kho" message={catalogs.error} />
    );
  }
  return <StockView catalogs={catalogs.data} canEdit={user.isManager} />;
}
