import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { ManagersOnly } from "@/components/attendance/managers-only";
import { PrintButton } from "@/components/attendance/print-button";
import { PrintSheet } from "@/components/attendance/print-sheet";
import { LoadError } from "@/components/finance/load-error";
import { NavLink } from "@/components/manager/nav-link";
import { Loading, Skeleton } from "@/components/manager/skeletons";
import { getSheet } from "@/lib/attendance/data";
import { getCurrentUser } from "@/lib/auth";
import { getToday } from "@/lib/finance/data";
import { parsePeriod } from "@/lib/finance/period";
import type { MonthSearchParams } from "@/lib/finance/read-period";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "In bảng công · ResortManagement" };

type Props = { searchParams: MonthSearchParams };

export default function PrintPage({ searchParams }: Props) {
  return (
    <Suspense
      fallback={
        <Loading className="space-y-4">
          <Skeleton className="h-9 pointer-coarse:h-11" />
          <Skeleton className="h-[60vh]" />
        </Loading>
      }
    >
      <PrintContent searchParams={searchParams} />
    </Suspense>
  );
}

async function PrintContent({ searchParams }: Props) {
  await prefetch();
  const [params, user, today] = await Promise.all([
    searchParams,
    getCurrentUser(),
    getToday(),
  ]);
  if (!can(user.role, "readPeople")) return <ManagersOnly />;
  const sheet = await getSheet(parsePeriod(params.month, today).key, today);
  if (sheet.error !== null) {
    return (
      <LoadError title="Chưa đọc được bảng chấm công" message={sheet.error} />
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 print:hidden">
        <NavLink
          href={`/attendance?month=${sheet.data.month}&view=month`}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground pointer-coarse:min-h-11"
        >
          <ArrowLeft aria-hidden className="size-4" />
          Bảng chấm công
        </NavLink>
        <PrintButton />
      </div>
      <PrintSheet sheet={sheet.data} />
    </div>
  );
}
