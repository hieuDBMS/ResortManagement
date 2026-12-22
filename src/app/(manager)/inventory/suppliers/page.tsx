import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { LoadError } from "@/components/finance/load-error";
import { SuppliersView } from "@/components/inventory/suppliers-view";
import { PageHeader } from "@/components/manager/page-header";
import {
  ListToolsSkeleton,
  Loading,
  StatTilesSkeleton,
  TableSkeleton,
} from "@/components/manager/skeletons";
import { getCurrentUser } from "@/lib/auth";
import { getToday } from "@/lib/finance/data";
import { getSuppliers } from "@/lib/inventory/data";

export const metadata: Metadata = { title: "Nhà cung cấp · Retreat Tây Ninh" };

export default function SuppliersPage() {
  return (
    <>
      <PageHeader
        title="Nhà cung cấp"
        description="Liên hệ, hàng đã mua và tiền còn nợ. Tiền còn nợ là các khoản chi “Chưa chi” ghi từ phiếu nhập."
      />
      <Suspense
        fallback={
          <Loading className="space-y-4">
            <StatTilesSkeleton
              count={2}
              className="grid-cols-2"
              hint="h-8 sm:h-4"
            />
            <ListToolsSkeleton className="flex-col sm:flex-row" />
            <TableSkeleton />
          </Loading>
        }
      >
        <SuppliersContent />
      </Suspense>
    </>
  );
}

async function SuppliersContent() {
  await prefetch();
  const [suppliers, today, user] = await Promise.all([
    getSuppliers(),
    getToday(),
    getCurrentUser(),
  ]);
  if (suppliers.error !== null) {
    return (
      <LoadError title="Chưa đọc được dữ liệu kho" message={suppliers.error} />
    );
  }
  // Their policies return no rows, which would read as "nothing is owed".
  if (user.role === "housekeeping") {
    return (
      <p className="rounded-xl border p-6 text-sm text-muted-foreground">
        Chỉ quản lý và lễ tân xem được nhà cung cấp và tiền còn nợ.
      </p>
    );
  }
  return (
    <SuppliersView
      rows={suppliers.data}
      today={today}
      canEdit={user.isManager}
    />
  );
}
