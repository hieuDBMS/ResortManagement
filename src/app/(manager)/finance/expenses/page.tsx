import type { Metadata } from "next";
import { Suspense } from "react";

import { BarList } from "@/components/charts/bar-list";
import { ExpensesView } from "@/components/finance/expenses-view";
import { LoadError } from "@/components/finance/load-error";
import { PeriodNav, PeriodNavSkeleton } from "@/components/finance/period-nav";
import { readPeriod, type MonthSearchParams } from "@/lib/finance/read-period";
import { CardStrip } from "@/components/manager/card-strip";
import { PageHeader } from "@/components/manager/page-header";
import {
  CardSkeleton,
  ListToolsSkeleton,
  Loading,
  StatTilesSkeleton,
  TableSkeleton,
} from "@/components/manager/skeletons";
import { StatTile } from "@/components/manager/stat-tile";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth";
import { getCatalogs, getExpenses } from "@/lib/finance/data";
import { defaultDateFor } from "@/lib/finance/period";
import { sumBy } from "@/lib/finance/report";
import type { ExpenseRow } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";

export const metadata: Metadata = { title: "Khoản chi · ResortManagement" };

type Props = { searchParams: MonthSearchParams };

export default function ExpensesPage({ searchParams }: Props) {
  return (
    <>
      <PageHeader
        title="Khoản chi"
        description="Chỉ khoản “Đã chi” mới trừ vào quỹ và tính vào tổng chi. Khoản đã xóa không khôi phục được."
      />
      <div className="space-y-4">
        <Suspense fallback={<PeriodNavSkeleton />}>
          <PeriodNav basePath="/finance/expenses" />
        </Suspense>
        <Suspense fallback={<ExpensesSkeleton />}>
          <ExpensesContent searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

const sum = (rows: ExpenseRow[]) =>
  rows.reduce((total, row) => total + row.amount, 0);

function ExpensesSkeleton() {
  return (
    <Loading className="space-y-4">
      <StatTilesSkeleton count={2} className="grid-cols-2" hint="h-8 sm:h-4" />
      <CardStrip>
        <CardSkeleton bodyClassName="h-28" />
        <CardSkeleton bodyClassName="h-28" />
      </CardStrip>
      <ListToolsSkeleton className="flex-col" />
      <TableSkeleton />
    </Loading>
  );
}

async function ExpensesContent({ searchParams }: Props) {
  const { period, today } = await readPeriod(searchParams);
  const [expenses, catalogs, user] = await Promise.all([
    getExpenses(period.key),
    getCatalogs(),
    getCurrentUser(),
  ]);
  if (expenses.error !== null || catalogs.error !== null) {
    return <LoadError message={(expenses.error ?? catalogs.error)!} />;
  }

  const paid = expenses.data
    .filter((row) => row.status === "paid")
    .map((row) => ({ ...row, kind: "expense" as const }));
  const unpaid = expenses.data.filter((row) => row.status === "draft");

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <StatTile
          label={`Đã chi ${period.label.toLowerCase()}`}
          value={formatVND(sum(paid))}
          hint={`${paid.length} khoản đã chi`}
        />
        <StatTile
          label="Chưa chi"
          value={formatVND(sum(unpaid))}
          hint={`${unpaid.length} khoản đã ghi nhưng chưa trả tiền`}
        />
      </div>

      <CardStrip>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Đã chi theo hạng mục</CardTitle>
          </CardHeader>
          <CardContent>
            <BarList
              title="Đã chi theo hạng mục"
              data={sumBy(paid, "expense", (row) => row.category)}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Đã chi theo bộ phận</CardTitle>
          </CardHeader>
          <CardContent>
            <BarList
              title="Đã chi theo bộ phận"
              data={sumBy(paid, "expense", (row) => row.department)}
            />
          </CardContent>
        </Card>
      </CardStrip>

      <ExpensesView
        rows={expenses.data}
        catalogs={catalogs.data}
        canEdit={user.isManager}
        defaultDate={defaultDateFor(period, today)}
      />
    </div>
  );
}
