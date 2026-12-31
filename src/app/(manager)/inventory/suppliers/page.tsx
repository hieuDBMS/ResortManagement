import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { LoadError } from "@/components/finance/load-error";
import { SuppliersView } from "@/components/inventory/suppliers-view";
import { NoAccess } from "@/components/manager/no-access";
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
import { can } from "@/lib/permissions";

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
            <div className="space-y-3">
              <ListToolsSkeleton filter={false} />
              <TableSkeleton />
            </div>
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
  if (!can(user.role, "readFinance")) {
    return (
      <NoAccess>
        Chỉ quản lý, giám đốc và lễ tân xem được nhà cung cấp và tiền còn nợ.
      </NoAccess>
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
