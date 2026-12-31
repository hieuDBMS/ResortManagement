import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { LoadError } from "@/components/finance/load-error";
import { NavLink } from "@/components/manager/nav-link";
import {
  ControlSkeleton,
  Loading,
  PanelSkeleton,
  Skeleton,
  TableSkeleton,
} from "@/components/manager/skeletons";
import { RequestDetail } from "@/components/purchasing/request-detail";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { getCatalogs } from "@/lib/finance/data";
import { parseIds } from "@/lib/finance/forms";
import { can } from "@/lib/permissions";
import { getPendingRequests, getRequest } from "@/lib/purchasing/data";

export const metadata: Metadata = {
  title: "Đề xuất mua hàng · Retreat Tây Ninh",
};

type Props = { params: Promise<{ id: string }> };

export default function RequestPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <Loading className="space-y-4">
          <Skeleton className="h-5 w-32 pointer-coarse:h-11" />
          <div className="space-y-3">
            <Skeleton className="h-14 w-full max-w-md" />
            <ControlSkeleton className="w-full max-w-lg pointer-coarse:max-sm:mb-13" />
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
            <PanelSkeleton lines={2} className="h-68 lg:order-last lg:h-104" />
            <TableSkeleton rows={4} />
          </div>
        </Loading>
      }
    >
      <RequestContent params={params} />
    </Suspense>
  );
}

async function RequestContent({ params }: Props) {
  await prefetch();
  const [id] = parseIds([(await params).id]) ?? [];
  if (!id) return <Missing />;
  const [request, catalogs, user, next] = await Promise.all([
    getRequest(id),
    getCatalogs("resort"),
    getCurrentUser(),
    nextAfter(id),
  ]);
  if (request.error !== null || catalogs.error !== null) {
    return (
      <LoadError
        title="Chưa đọc được đề xuất mua hàng"
        message={(request.error ?? catalogs.error)!}
      />
    );
  }
  if (!request.data) return <Missing />;
  return (
    <RequestDetail
      request={request.data}
      catalogs={{ departments: catalogs.data.departments }}
      user={{ id: user.id, role: user.role }}
      next={next}
    />
  );
}

/** The oldest other request that waits, for who may decide (FR-P07). */
async function nextAfter(id: string) {
  const user = await getCurrentUser();
  if (!can(user.role, "approvePurchases")) return null;
  // Only a shortcut: without an answer it is left out.
  const others = ((await getPendingRequests()).data ?? []).filter(
    (request) => request.id !== id,
  );
  const [first] = others;
  return first
    ? { id: first.id, title: first.title, count: others.length }
    : null;
}

function Missing() {
  return (
    <div className="space-y-4 panel p-6">
      <h1 className="text-lg font-semibold">Không có đề xuất này</h1>
      <p className="text-sm text-muted-foreground">
        Đề xuất đã bị xóa, hoặc link chưa đúng.
      </p>
      <Button asChild variant="outline">
        <NavLink href="/purchasing">Xem tất cả đề xuất</NavLink>
      </Button>
    </div>
  );
}
