import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { LoadError } from "@/components/finance/load-error";
import { PeriodNav, PeriodNavSkeleton } from "@/components/finance/period-nav";
import { DocumentsView } from "@/components/inventory/documents-view";
import { PageHeader } from "@/components/manager/page-header";
import { PeriodMove } from "@/components/manager/period-move";
import {
  ListToolsSkeleton,
  Loading,
  TableSkeleton,
} from "@/components/manager/skeletons";
import { getCurrentUser } from "@/lib/auth";
import { readPeriod, type MonthSearchParams } from "@/lib/finance/read-period";
import { getDocuments } from "@/lib/inventory/data";
import { getDocumentCatalogs } from "@/lib/inventory/screen";
import { getPictureBook } from "@/lib/receipts/data";

export const metadata: Metadata = { title: "Phiếu kho · Retreat Tây Ninh" };

type Props = { searchParams: MonthSearchParams };

export default function DocumentsPage({ searchParams }: Props) {
  return (
    <>
      <PageHeader
        title="Phiếu kho"
        description="Nhập, xuất, chuyển kho và kiểm kê. Mở một phiếu để xem, sửa hoặc xóa."
      />
      <div className="space-y-4">
        <Suspense fallback={<PeriodNavSkeleton />}>
          <PeriodNav basePath="/inventory/documents" />
        </Suspense>
        <Suspense
          fallback={
            <Loading className="space-y-4">
              <ListToolsSkeleton className="flex-col sm:flex-row" />
              <TableSkeleton />
            </Loading>
          }
        >
          <DocumentsContent searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function DocumentsContent({ searchParams }: Props) {
  await prefetch();
  const { period } = await readPeriod(searchParams);
  const [documents, catalogs, user, pictures] = await Promise.all([
    getDocuments(period.key),
    getDocumentCatalogs(),
    getCurrentUser(),
    getPictureBook("document", period.from, period.to),
  ]);
  if (documents.error !== null || catalogs.error !== null) {
    return (
      <LoadError
        title="Chưa đọc được dữ liệu kho"
        message={(documents.error ?? catalogs.error)!}
      />
    );
  }
  return (
    <PeriodMove at={period.key}>
      <DocumentsView
        rows={documents.data}
        catalogs={catalogs.data}
        pictures={pictures}
        canEdit={user.isManager}
      />
    </PeriodMove>
  );
}
