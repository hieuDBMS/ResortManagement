import type { Metadata } from "next";
import { Suspense } from "react";

import { BarList } from "@/components/charts/bar-list";
import { IncomesView } from "@/components/finance/incomes-view";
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
import { getCatalogs, getIncomes } from "@/lib/finance/data";
import { defaultDateFor } from "@/lib/finance/period";
import { sumBy } from "@/lib/finance/report";
import { formatVND } from "@/lib/format";

export const metadata: Metadata = { title: "Khoản thu · ResortManagement" };

type Props = { searchParams: MonthSearchParams };

export default function IncomesPage({ searchParams }: Props) {
  return (
    <>
      <PageHeader
        title="Khoản thu"
        description="Mọi khoản tiền vào: tiền phòng, nhà hàng, spa, tour, sự kiện. Khoản đã xóa không khôi phục được."
      />
      <div className="space-y-4">
        <Suspense fallback={<PeriodNavSkeleton />}>
          <PeriodNav basePath="/finance/incomes" />
        </Suspense>
        <Suspense fallback={<IncomesSkeleton />}>
          <IncomesContent searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

function IncomesSkeleton() {
  return (
    <Loading className="space-y-4">
      <StatTilesSkeleton count={1} className="sm:grid-cols-3" />
      <CardStrip>
        <CardSkeleton bodyClassName="h-36" />
        <CardSkeleton bodyClassName="h-36" />
      </CardStrip>
      <ListToolsSkeleton className="flex-col sm:flex-row" />
      <TableSkeleton />
    </Loading>
  );
}

async function IncomesContent({ searchParams }: Props) {
  const { period, today } = await readPeriod(searchParams);
  const [incomes, catalogs, user] = await Promise.all([
    getIncomes(period.key),
    getCatalogs(),
    getCurrentUser(),
  ]);
  if (incomes.error !== null || catalogs.error !== null) {
    return <LoadError message={(incomes.error ?? catalogs.error)!} />;
  }

  const posted = incomes.data
    .filter((row) => !row.void_reason)
    .map((row) => ({ ...row, kind: "income" as const }));
  const total = posted.reduce((sum, row) => sum + row.amount, 0);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label={`Tổng thu ${period.label.toLowerCase()}`}
          value={formatVND(total)}
          hint={`${posted.length} khoản đã ghi sổ`}
        />
      </div>

      <CardStrip>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Thu theo nguồn</CardTitle>
          </CardHeader>
          <CardContent>
            <BarList
              title="Thu theo nguồn"
              data={sumBy(posted, "income", (row) => row.category)}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Thu theo phương thức</CardTitle>
          </CardHeader>
          <CardContent>
            <BarList
              title="Thu theo phương thức thanh toán"
              data={sumBy(posted, "income", (row) => row.payment_method)}
            />
          </CardContent>
        </Card>
      </CardStrip>

      <IncomesView
        rows={incomes.data}
        catalogs={catalogs.data}
        canEdit={user.isManager}
        defaultDate={defaultDateFor(period, today)}
      />
    </div>
  );
}
