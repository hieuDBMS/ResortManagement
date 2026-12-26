import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { LoadError } from "@/components/finance/load-error";
import { FinanceReadersOnly, NoAccess } from "@/components/manager/no-access";
import { PageHeader } from "@/components/manager/page-header";
import { Loading, Skeleton } from "@/components/manager/skeletons";
import { BillView } from "@/components/receipts/bill-view";
import { getCurrentUser } from "@/lib/auth";
import { parseIds } from "@/lib/finance/forms";
import { can } from "@/lib/permissions";
import { getBill } from "@/lib/receipts/data";

export const metadata: Metadata = { title: "Ảnh hóa đơn · Retreat Tây Ninh" };

type Props = { params: Promise<{ id: string }> };

/** The photos of one bill (FR-F26): links in Excel files and on paper lead here. */
export default function BillPage({ params }: Props) {
  return (
    <>
      <PageHeader title="Ảnh hóa đơn" />
      <Suspense
        fallback={
          <Loading className="space-y-4">
            <Skeleton className="h-28 rounded-xl" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              <Skeleton className="aspect-3/4 rounded-lg" />
              <Skeleton className="aspect-3/4 rounded-lg" />
            </div>
          </Loading>
        }
      >
        <BillContent params={params} />
      </Suspense>
    </>
  );
}

async function BillContent({ params }: Props) {
  await prefetch();
  const [id] = parseIds([(await params).id]) ?? [];
  if (!id) return <Missing />;
  const [bill, user] = await Promise.all([getBill(id), getCurrentUser()]);
  if (!can(user.role, "readFinance")) return <FinanceReadersOnly />;
  if (bill.error !== null) {
    return <LoadError title="Chưa đọc được ảnh hóa đơn" message={bill.error} />;
  }
  if (!bill.data) return <Missing />;
  return (
    <BillView {...bill.data} ready={bill.ready} canEdit={user.isManager} />
  );
}

function Missing() {
  return (
    <NoAccess>Không tìm thấy chứng từ này, hoặc chứng từ đã bị xóa.</NoAccess>
  );
}
