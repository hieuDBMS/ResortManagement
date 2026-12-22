import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { EmployeesView } from "@/components/attendance/employees-view";
import { ManagersOnly } from "@/components/attendance/managers-only";
import { LoadError } from "@/components/finance/load-error";
import { PageHeader } from "@/components/manager/page-header";
import {
  ListToolsSkeleton,
  Loading,
  TableSkeleton,
} from "@/components/manager/skeletons";
import { getEmployees } from "@/lib/attendance/data";
import { getCurrentUser } from "@/lib/auth";
import { getCatalogs, getToday } from "@/lib/finance/data";
import { can } from "@/lib/permissions";

export const metadata: Metadata = {
  title: "Hồ sơ nhân viên · Retreat Tây Ninh",
};

export default function EmployeesPage() {
  return (
    <>
      <PageHeader
        title="Hồ sơ nhân viên"
        description="Người làm việc tại resort, dùng để chấm công. Không cần tài khoản đăng nhập."
      />
      <Suspense
        fallback={
          <Loading className="space-y-3">
            <ListToolsSkeleton className="max-sm:flex-col" />
            <div className="h-5" />
            <TableSkeleton />
          </Loading>
        }
      >
        <EmployeesContent />
      </Suspense>
    </>
  );
}

async function EmployeesContent() {
  await prefetch();
  const [user, employees, catalogs, today] = await Promise.all([
    getCurrentUser(),
    getEmployees(),
    getCatalogs(),
    getToday(),
  ]);
  if (!can(user.role, "readPeople")) return <ManagersOnly />;
  const error = employees.error ?? catalogs.error;
  if (error !== null) {
    return <LoadError title="Chưa đọc được hồ sơ nhân viên" message={error} />;
  }
  return (
    <EmployeesView
      rows={employees.data!}
      departments={catalogs.data!.departments}
      today={today}
      canEdit={user.isManager}
    />
  );
}
