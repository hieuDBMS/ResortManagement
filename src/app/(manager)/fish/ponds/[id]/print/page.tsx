import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { LoadError } from "@/components/finance/load-error";
import { FinanceReadersOnly } from "@/components/manager/no-access";
import { Loading, Skeleton } from "@/components/manager/skeletons";
import { LogbookPaper } from "@/components/ponds/logbook";
import { MissingCrop } from "@/components/ponds/missing-crop";
import { getCurrentUser } from "@/lib/auth";
import { getHour, getToday } from "@/lib/finance/data";
import { parseIds } from "@/lib/finance/forms";
import { can } from "@/lib/permissions";
import { getCrop, getEntries, getLotSales } from "@/lib/ponds/data";
import { logbookOf } from "@/lib/ponds/log";
import { cropView } from "@/lib/ponds/view";

export const metadata: Metadata = {
  title: "Nhật ký nuôi cá · Retreat Tây Ninh",
};

type Props = { params: Promise<{ id: string }> };

/** The log as the resort's paper form (FR-N11). */
export default function LogbookPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <Loading className="space-y-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-9 w-40 rounded-full pointer-coarse:h-11" />
          </div>
          <Skeleton className="h-150 rounded-2xl" />
        </Loading>
      }
    >
      <LogbookContent params={params} />
    </Suspense>
  );
}

async function LogbookContent({ params }: Props) {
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
        title="Chưa đọc được nhật ký"
        message={(crop.error ?? entries.error)!}
      />
    );
  }
  if (!crop.data) return <MissingCrop />;
  const { board, pond, isFirst } = crop.data;
  return (
    <LogbookPaper
      view={cropView(board, pond, { today, hour, isFirst, lots })}
      book={logbookOf(entries.data, board.crop, lots)}
    />
  );
}
