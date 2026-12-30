import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { BarList } from "@/components/charts/bar-list";
import { LoadError } from "@/components/finance/load-error";
import { PeriodNav, PeriodNavSkeleton } from "@/components/finance/period-nav";
import { ReportTable } from "@/components/inventory/report-table";
import {
  ReportExport,
  WarehouseSelect,
} from "@/components/inventory/report-tools";
import { CardStrip } from "@/components/manager/card-strip";
import { PageHeader } from "@/components/manager/page-header";
import { PeriodMove } from "@/components/manager/period-move";
import {
  CardSkeleton,
  Loading,
  Skeleton,
  StatTilesSkeleton,
  TableSkeleton,
} from "@/components/manager/skeletons";
import { StatTile } from "@/components/manager/stat-tile";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { MonthSearchParams } from "@/lib/finance/read-period";
import { formatVND } from "@/lib/format";
import { readStockReport } from "@/lib/inventory/read-report";
import {
  closingByCategory,
  reportTotals,
  usageBars,
} from "@/lib/inventory/report";

export const metadata: Metadata = {
  title: "Nhập xuất tồn · Retreat Tây Ninh",
};

type Props = { searchParams: MonthSearchParams };

export default function StockReportPage({ searchParams }: Props) {
  return (
    <>
      <PageHeader
        title="Nhập xuất tồn"
        description="Tồn đầu kỳ + nhập − xuất = tồn cuối kỳ, theo từng mặt hàng."
      />
      <div className="space-y-4">
        <Suspense fallback={<PeriodNavSkeleton />}>
          <PeriodNav basePath="/inventory/report" keep={["warehouse"]} />
        </Suspense>
        <Suspense fallback={<ReportSkeleton />}>
          <ReportContent searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

function ReportSkeleton() {
  return (
    <Loading className="space-y-4">
      <Skeleton className="h-9 sm:w-80 pointer-coarse:h-11" />
      <StatTilesSkeleton
        count={4}
        className="grid-cols-2 xl:grid-cols-4"
        hint={null}
      />
      <CardStrip>
        <CardSkeleton bodyClassName="h-28" />
        <CardSkeleton bodyClassName="h-28" />
      </CardStrip>
      <TableSkeleton />
    </Loading>
  );
}

async function ReportContent({ searchParams }: Props) {
  await prefetch();
  const report = await readStockReport(searchParams);
  if (report.error !== null) {
    return (
      <LoadError title="Chưa đọc được dữ liệu kho" message={report.error} />
    );
  }
  const { period, lines, usage, warehouses, warehouse } = report;
  const totals = reportTotals(lines);

  return (
    <PeriodMove at={period.key} className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 max-sm:*:flex-1 print:hidden">
        <WarehouseSelect warehouses={warehouses} value={warehouse?.id ?? ""} />
        <ReportExport />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatTile label="Tồn đầu kỳ" value={formatVND(totals.opening)} />
        <StatTile label="Nhập trong kỳ" value={formatVND(totals.received)} />
        <StatTile label="Xuất trong kỳ" value={formatVND(totals.issued)} />
        <StatTile label="Tồn cuối kỳ" value={formatVND(totals.closing)} />
      </div>
      <CardStrip>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Hàng xuất đi đâu</CardTitle>
          </CardHeader>
          <CardContent>
            <BarList
              title="Hàng xuất theo bộ phận và lý do"
              color="var(--chart-2)"
              data={usageBars(usage)}
              empty="Chưa xuất hàng trong kỳ này."
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tồn cuối theo nhóm hàng</CardTitle>
          </CardHeader>
          <CardContent>
            <BarList
              title="Giá trị tồn cuối theo nhóm hàng"
              data={closingByCategory(lines)}
              empty="Không còn hàng cuối kỳ này."
            />
          </CardContent>
        </Card>
      </CardStrip>
      <ReportTable lines={lines} />
    </PeriodMove>
  );
}
