import type { Metadata } from "next";
import { Suspense } from "react";

import { BarList } from "@/components/charts/bar-list";
import { ColumnChart } from "@/components/charts/column-chart";
import { LoadError, TableSkeleton } from "@/components/finance/load-error";
import { PeriodNav } from "@/components/finance/period-nav";
import { PageHeader } from "@/components/manager/page-header";
import { StatTile } from "@/components/manager/stat-tile";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { loadFinanceOverview } from "@/lib/finance/overview";
import { parsePeriod } from "@/lib/finance/period";
import { financeContext, listOpenInvoices } from "@/lib/finance/queries";
import { receivableAging, sumBy } from "@/lib/finance/report";
import { formatVND, percentChange } from "@/lib/format";

export const metadata: Metadata = {
  title: "Báo cáo thu chi · ResortManagement",
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const SERIES = [
  { name: "Thu", color: "var(--chart-1)" },
  { name: "Chi", color: "var(--chart-2)" },
];

export default function ReportsPage({ searchParams }: Props) {
  return (
    <>
      <PageHeader
        title="Báo cáo thu chi"
        description="Tính từ các khoản thu chưa hủy và các khoản chi đã chi, cùng nguồn với danh sách Khoản thu, Khoản chi và số dư quỹ."
      />
      <Suspense fallback={<TableSkeleton />}>
        <ReportContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ReportContent({ searchParams }: Props) {
  const { supabase, today } = await financeContext();
  const period = parsePeriod((await searchParams).month, today);
  const [overview, open] = await Promise.all([
    loadFinanceOverview(supabase, period, today),
    listOpenInvoices(supabase),
  ]);
  const error = overview.error ?? open.error;
  if (error) return <LoadError message={error} />;
  const o = overview.data!;
  const receivable = open.data!.reduce((sum, i) => sum + i.total - i.paid, 0);
  const change = (a: number, b: number) => ({
    ratio: percentChange(a, b),
    period: o.comparePeriod,
  });

  return (
    <div className="space-y-4">
      <PeriodNav
        period={period}
        basePath="/finance/reports"
        currentKey={today.slice(0, 7)}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
        <StatTile
          label="Còn phải thu"
          value={formatVND(receivable)}
          hint={`${open.data!.length} hóa đơn chưa thu đủ, mọi tháng`}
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
            series={SERIES}
            showDifference
          />
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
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
              series={SERIES}
              showDifference
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Tuổi công nợ</CardTitle>
            <CardDescription>
              Số còn phải thu theo ngày lập hóa đơn.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <BarList
              title="Tuổi công nợ"
              data={receivableAging(open.data!, today)}
              empty="Không còn hóa đơn nào phải thu."
            />
          </CardContent>
        </Card>
      </div>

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
