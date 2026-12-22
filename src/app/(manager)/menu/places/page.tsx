import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { LoadError } from "@/components/finance/load-error";
import { PlacesView } from "@/components/menu/places-view";
import { PageHeader } from "@/components/manager/page-header";
import {
  ListToolsSkeleton,
  Loading,
  TableSkeleton,
} from "@/components/manager/skeletons";
import { getCurrentUser } from "@/lib/auth";
import { getPlaces } from "@/lib/menu/data";

export const metadata: Metadata = {
  title: "Bàn, phòng & mã QR · Retreat Tây Ninh",
};

export default function PlacesPage() {
  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title="Bàn, phòng & mã QR"
          description="Mỗi bàn và mỗi phòng có một mã QR. Khách quét để xem thực đơn và gọi món; bếp biết món đi đâu."
        />
      </div>
      <Suspense
        fallback={
          <Loading className="space-y-4">
            <ListToolsSkeleton className="flex-col sm:flex-row" />
            <TableSkeleton />
          </Loading>
        }
      >
        <PlacesContent />
      </Suspense>
    </>
  );
}

async function PlacesContent() {
  await prefetch();
  const [places, user] = await Promise.all([getPlaces(), getCurrentUser()]);
  if (places.error !== null) {
    return (
      <LoadError title="Chưa đọc được bàn, phòng" message={places.error} />
    );
  }
  return <PlacesView places={places.data} canEdit={user.isManager} />;
}
