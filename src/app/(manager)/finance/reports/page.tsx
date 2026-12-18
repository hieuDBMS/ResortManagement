import type { Metadata } from "next";
import { Suspense } from "react";

import { BarList } from "@/components/charts/bar-list";
import { ColumnChart } from "@/components/charts/column-chart";
import { LoadError } from "@/components/finance/load-error";
import { PeriodNav, PeriodNavSkeleton } from "@/components/finance/period-nav";
import { readPeriod, type MonthSearchParams } from "@/lib/finance/read-period";
import { PageHeader } from "@/components/manager/page-header";
import {
  CardSkeleton,
  Loading,
  StatTilesSkeleton,
} from "@/components/manager/skeletons";
import { StatTile } from "@/components/manager/stat-tile";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { loadFinanceOverview } from "@/lib/finance/overview";
import { FINANCE_SERIES, sumBy } from "@/lib/finance/report";
import { formatVND, percentChange } from "@/lib/format";

export const metadata: Metadata = {
  title: "Báo cáo thu chi · ResortManagement",
};

type Props = { searchParams: MonthSearchParams };

export default function ReportsPage({ searchParams }: Props) {
  return (
    <>
      <PageHeader
        title="Báo cáo thu chi"
        description="Tính từ các khoản thu chưa hủy và các khoản chi đã chi, cùng nguồn với danh sách Khoản thu, Khoản chi và số dư quỹ."
      />
      <div className="space-y-4">
        <Suspense fallback={<PeriodNavSkeleton />}>
          <PeriodNav basePath="/finance/reports" />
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
      <StatTilesSkeleton count={3} className="sm:grid-cols-3" />
      <CardSkeleton bodyClassName="h-64" />
      <CardSkeleton bodyClassName="h-64" />
    </Loading>
  );
}

async function ReportContent({ searchParams }: Props) {
  const { period, today } = await readPeriod(searchParams);
  const overview = await loadFinanceOverview(period, today);
  if (overview.error) return <LoadError message={overview.error} />;
  const o = overview.data!;
  const change = (a: number, b: number) => ({
    ratio: percentChange(a, b),
    period: o.comparePeriod,
  });

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label="Tổng thu"
          value={formatVND(o.current.income)}
          change={change(o.current.income, o.previous.income)}
        />
        <StatTile
          label="Tổng chi"
          value={formatVND(o.current.expense)}
          upIsGood={false}
          change={change(o.current.expense, o.previous.expense)}
        />
        <StatTile
          label={
            o.current.net >= 0
              ? "Chênh lệch thu − chi (lãi)"
              : "Chênh lệch thu − chi (lỗ)"
          }
          value={formatVND(o.current.net)}
          change={change(o.current.net, o.previous.net)}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Thu và chi theo ngày</CardTitle>
          <CardDescription>
            {period.label}. Rê chuột vào một ngày để xem số.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ColumnChart
            title="Thu và chi theo ngày"
            data={o.daily}
            series={FINANCE_SERIES}
            showDifference
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Thu và chi 6 tháng</CardTitle>
          <CardDescription>
            Kết thúc ở {period.label.toLowerCase()}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ColumnChart
            title="Thu và chi theo tháng"
            data={o.monthly}
            series={FINANCE_SERIES}
            showDifference
          />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <BreakdownCard
          title="Thu theo nguồn"
          data={sumBy(o.month, "income", (e) => e.category)}
        />
        <BreakdownCard
          title="Thu theo phương thức"
          data={sumBy(o.month, "income", (e) => e.payment_method)}
        />
        <BreakdownCard
          title="Chi theo hạng mục"
          data={sumBy(o.month, "expense", (e) => e.category)}
        />
        <BreakdownCard
          title="Chi theo bộ phận"
          data={sumBy(o.month, "expense", (e) => e.department)}
        />
      </div>
    </div>
  );
}

function BreakdownCard({
  title,
  data,
}: {
  title: string;
  data: Parameters<typeof BarList>[0]["data"];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <BarList title={title} data={data} />
      </CardContent>
    </Card>
  );
}
