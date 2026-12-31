import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { LoadError } from "@/components/finance/load-error";
import { FinanceReadersOnly } from "@/components/manager/no-access";
import {
  Loading,
  PanelSkeleton,
  Skeleton,
} from "@/components/manager/skeletons";
import { CropScreen } from "@/components/ponds/crop-view";
import { MissingCrop } from "@/components/ponds/missing-crop";
import { getCurrentUser } from "@/lib/auth";
import { getHour, getToday } from "@/lib/finance/data";
import { parseIds } from "@/lib/finance/forms";
import { can } from "@/lib/permissions";
import { getCrop, getEntries, getLotSales } from "@/lib/ponds/data";
import { cropView } from "@/lib/ponds/view";

export const metadata: Metadata = { title: "Vụ nuôi cá · Retreat Tây Ninh" };

type Props = { params: Promise<{ id: string }> };

export default function CropPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <Loading className="space-y-4">
          <Skeleton className="h-5 w-24 pointer-coarse:h-11" />
          <Skeleton className="h-19 w-full max-w-md sm:h-14" />
          <PanelSkeleton small className="h-45 sm:h-29" />
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-19 rounded-2xl" />
            ))}
          </div>
          <PanelSkeleton small lines={4} className="h-72" />
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <PanelSkeleton small lines={6} className="h-150" />
            <PanelSkeleton lines={4} className="h-80" />
          </div>
        </Loading>
      }
    >
      <CropContent params={params} />
    </Suspense>
  );
}

async function CropContent({ params }: Props) {
  await prefetch();
  const [id] = parseIds([(await params).id]) ?? [];
  if (!id) return <MissingCrop />;
  const [crop, entries, lots, user, today, hour] = await Promise.all([
    getCrop(id),
    getEntries(id),
    getLotSales(),
    getCurrentUser(),
    getToday(),
    getHour(),
  ]);
  if (!can(user.role, "readFinance")) return <FinanceReadersOnly />;
  if (crop.error !== null || entries.error !== null) {
    return (
      <LoadError
        title="Chưa đọc được vụ nuôi"
        message={(crop.error ?? entries.error)!}
      />
    );
  }
  if (!crop.data) return <MissingCrop />;
  const { board, pond, isFirst, taken } = crop.data;
  const mine = board.harvests.map(({ lot_id }) => lot_id);
  return (
    <CropScreen
      key={id}
      view={cropView(board, pond, { today, hour, isFirst, lots })}
      entries={entries.data}
      lots={lots}
      freeLots={lots.filter(
        (lot) => !taken.includes(lot.id) || mine.includes(lot.id),
      )}
      isFirst={isFirst}
      today={today}
      canWrite={user.isManager}
    />
  );
}
