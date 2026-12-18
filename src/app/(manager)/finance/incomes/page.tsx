import type { Metadata } from "next";
import { Suspense } from "react";

import { BarList } from "@/components/charts/bar-list";
import { IncomesView } from "@/components/finance/incomes-view";
import { LoadError, TableSkeleton } from "@/components/finance/load-error";
import { PeriodNav } from "@/components/finance/period-nav";
import { PageHeader } from "@/components/manager/page-header";
import { StatTile } from "@/components/manager/stat-tile";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { defaultDateFor, parsePeriod } from "@/lib/finance/period";
import {
  financeContext,
  listIncomes,
  loadCatalogs,
} from "@/lib/finance/queries";
import { sumBy } from "@/lib/finance/report";
import { formatVND } from "@/lib/format";

export const metadata: Metadata = { title: "Khoản thu · ResortManagement" };

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function IncomesPage({ searchParams }: Props) {
  return (
    <>
      <PageHeader
        title="Khoản thu"
        description="Mọi khoản tiền vào: tiền phòng, nhà hàng, spa, tour, sự kiện. Khoản đã xóa không khôi phục được."
      />
      <Suspense fallback={<TableSkeleton />}>
        <IncomesContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function IncomesContent({ searchParams }: Props) {
  const { supabase, isManager, today } = await financeContext();
  const period = parsePeriod((await searchParams).month, today);
  const [incomes, catalogs] = await Promise.all([
    listIncomes(supabase, period),
    loadCatalogs(supabase),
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
      <PeriodNav
        period={period}
        basePath="/finance/incomes"
        currentKey={today.slice(0, 7)}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label={`Tổng thu ${period.label.toLowerCase()}`}
          value={formatVND(total)}
          hint={`${posted.length} khoản đã ghi sổ`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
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
      </div>

      <IncomesView
        rows={incomes.data}
        catalogs={catalogs.data}
        canEdit={isManager}
        defaultDate={defaultDateFor(period, today)}
      />
    </div>
  );
}
