import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { AttendanceView } from "@/components/attendance/attendance-view";
import { ManagersOnly } from "@/components/attendance/managers-only";
import { LoadError } from "@/components/finance/load-error";
import { PageHeader } from "@/components/manager/page-header";
import {
  ControlSkeleton,
  ListToolsSkeleton,
  Loading,
  PanelSkeleton,
  Skeleton,
  TableSkeleton,
} from "@/components/manager/skeletons";
import { getSheet } from "@/lib/attendance/data";
import { getCurrentUser } from "@/lib/auth";
import { getToday } from "@/lib/finance/data";
import { parsePeriod } from "@/lib/finance/period";
import type { MonthSearchParams } from "@/lib/finance/read-period";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Chấm công · Retreat Tây Ninh" };

type Props = { searchParams: MonthSearchParams };

export default function AttendancePage({ searchParams }: Props) {
  return (
    <>
      <PageHeader
        title="Chấm công"
        description="Chấm từng ngày hoặc cả tháng, rồi chốt công để tính lương."
      />
      <Suspense
        fallback={
          <Loading className="space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row">
              <ControlSkeleton className="h-10 lg:w-56 pointer-coarse:h-12" />
              <ControlSkeleton className="lg:w-72" />
              <ControlSkeleton className="w-64 lg:ml-auto" />
            </div>
            <ListToolsSkeleton className="max-sm:flex-col" />
            <PanelSkeleton
              small
              className="h-17.5 max-sm:h-27.5 pointer-coarse:h-19.5 max-sm:pointer-coarse:h-29.5"
            />
            <div className="space-y-2">
              <Skeleton className="ml-1 h-4 w-40" />
              <TableSkeleton />
            </div>
          </Loading>
        }
      >
        <AttendanceContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function AttendanceContent({ searchParams }: Props) {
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
  // Unsaved marks belong to one month.
  return (
    <AttendanceView
      key={sheet.data.month}
      sheet={sheet.data}
      canEdit={user.isManager}
    />
  );
}
