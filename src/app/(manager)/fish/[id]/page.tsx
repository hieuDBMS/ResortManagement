import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { LotView, MissingLot } from "@/components/fish/lot-view";
import { LoadError } from "@/components/finance/load-error";
import { FinanceReadersOnly } from "@/components/manager/no-access";
import {
  Loading,
  PanelSkeleton,
  Skeleton,
} from "@/components/manager/skeletons";
import { getCurrentUser } from "@/lib/auth";
import { getCatalogs } from "@/lib/finance/data";
import { parseIds } from "@/lib/finance/forms";
import { getFishBook, getFishLot } from "@/lib/fish/data";
import { formatDate } from "@/lib/format";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Đợt cân cá · Retreat Tây Ninh" };

type Props = { params: Promise<{ id: string }> };

export default function LotPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <Loading className="space-y-4">
          <Skeleton className="h-5 w-24 pointer-coarse:h-11" />
          <Skeleton className="h-24 w-full max-w-md max-sm:h-52" />
          <PanelSkeleton small className="h-19" />
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <PanelSkeleton lines={2} className="h-60 lg:order-last" />
            <PanelSkeleton lines={5} className="h-96" />
          </div>
        </Loading>
      }
    >
      <LotContent params={params} />
    </Suspense>
  );
}

async function LotContent({ params }: Props) {
  await prefetch();
  const [id] = parseIds([(await params).id]) ?? [];
  if (!id) return <MissingLot />;
  const [lot, book, catalogs, user] = await Promise.all([
    getFishLot(id),
    getFishBook(),
    getCatalogs("fish"),
    getCurrentUser(),
  ]);
  if (!can(user.role, "readFinance")) return <FinanceReadersOnly />;
  if (lot.error !== null || catalogs.error !== null) {
    return (
      <LoadError
        title="Chưa đọc được đợt cân cá"
        message={(lot.error ?? catalogs.error)!}
      />
    );
  }
  // Only to choose from: without them the screen still works.
  const lots = (book.data ?? []).filter((other) => !other.deleted_at);
  return (
    <LotView
      key={id}
      id={id}
      initial={lot.data}
      others={lots
        .filter((other) => other.id !== id && !other.closed_at)
        .map((other) => ({
          id: other.id,
          label: [other.buyer_name, formatDate(other.lot_date), other.number]
            .filter(Boolean)
            .join(" · "),
        }))}
      buyers={[...new Set(lots.flatMap((other) => other.buyer_name ?? []))]}
      catalogs={catalogs.data}
    />
  );
}
