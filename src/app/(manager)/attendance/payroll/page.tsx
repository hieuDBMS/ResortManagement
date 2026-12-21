import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { ManagersOnly } from "@/components/attendance/managers-only";
import { PayrollView } from "@/components/attendance/payroll-view";
import { LoadError } from "@/components/finance/load-error";
import { PageHeader } from "@/components/manager/page-header";
import {
  Loading,
  Skeleton,
  TableSkeleton,
} from "@/components/manager/skeletons";
import { getSheet } from "@/lib/attendance/data";
import { payrollOf } from "@/lib/attendance/payroll";
import { getCurrentUser } from "@/lib/auth";
import { getToday } from "@/lib/finance/data";
import { parsePeriod } from "@/lib/finance/period";
import type { MonthSearchParams } from "@/lib/finance/read-period";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Bảng lương · ResortManagement" };

type Props = { searchParams: MonthSearchParams };

export default function PayrollPage({ searchParams }: Props) {
  return (
    <>
      <PageHeader
        title="Bảng lương"
        description="Tự tính từ chấm công, lương cứng, tăng ca và số ngày nghỉ được hưởng."
      />
      <Suspense
        fallback={
          <Loading className="space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row">
              <Skeleton className="h-9 lg:w-56 pointer-coarse:h-11" />
              <Skeleton className="h-9 max-sm:h-20 lg:ml-auto lg:w-96 pointer-coarse:h-11 max-sm:pointer-coarse:h-24" />
            </div>
            <div className="grid gap-3 sm:gap-4 lg:grid-cols-3">
              <Skeleton className="h-52 rounded-2xl lg:col-span-2" />
              <Skeleton className="h-41 rounded-2xl lg:h-52" />
            </div>
            <div className="grid gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
              <Skeleton className="h-36 rounded-2xl" />
              <Skeleton className="h-36 rounded-2xl" />
              <Skeleton className="h-36 rounded-2xl" />
            </div>
            <Skeleton className="h-9 pointer-coarse:h-11" />
            <TableSkeleton />
          </Loading>
        }
      >
        <PayrollContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function PayrollContent({ searchParams }: Props) {
  await prefetch();
  const [params, user, today] = await Promise.all([
    searchParams,
    getCurrentUser(),
    getToday(),
  ]);
  if (!can(user.role, "readPeople")) return <ManagersOnly />;
  const sheet = await getSheet(parsePeriod(params.month, today).key, today);
  if (sheet.error !== null) {
    return <LoadError title="Chưa đọc được bảng lương" message={sheet.error} />;
  }
  return (
    <PayrollView
      key={sheet.data.month}
      payroll={payrollOf(sheet.data)}
      canEdit={user.isManager}
    />
  );
}
