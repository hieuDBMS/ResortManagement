import { Suspense } from "react";

import { ColumnChart } from "@/components/charts/column-chart";
import { CumulativeChart } from "@/components/charts/cumulative-chart";
import { LoadError } from "@/components/finance/load-error";
import { BreakdownCard } from "@/components/finance/report/breakdown-card";
import { EntryLines } from "@/components/finance/report/entry-lines";
import {
  FundTiles,
  FundTilesSkeleton,
} from "@/components/finance/report/funds";
import { InsightsCard } from "@/components/finance/report/insights-card";
import { HeroCard, KpiCard } from "@/components/finance/report/kpi-card";
import { MonthTable } from "@/components/finance/report/month-table";
import {
  CardSkeleton,
  Loading,
  Skeleton,
  StatTilesSkeleton,
} from "@/components/manager/skeletons";
import { StatTile } from "@/components/manager/stat-tile";
import { NavLink } from "@/components/manager/nav-link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getBalances, getUnpaidExpenses } from "@/lib/finance/data";
import { daysBetween } from "@/lib/finance/range";
import { readRange, type MonthSearchParams } from "@/lib/finance/read-period";
import { FINANCE_SERIES } from "@/lib/finance/report";
import { loadFinanceReport } from "@/lib/finance/report-data";
import { formatVND } from "@/lib/format";

const KPI_GRID =
  "grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 print:grid-cols-4";
const TILE_GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4";

/** The finance report (FR-D05 – FR-D08) for the period in the URL. */
export async function ReportView({
  searchParams,
}: {
  searchParams: MonthSearchParams;
}) {
  const { range, comparison, today } = await readRange(searchParams);
  // Started together; the report does not wait for the fund figures.
  const balances = getBalances();
  const unpaid = getUnpaidExpenses();
  const report = await loadFinanceReport(range, comparison, today);
  if (report.error !== null) return <LoadError message={report.error} />;

  const r = report.data;
  const { current, compared } = r;
  const hasPrevious =
    compared && (compared.previous.income > 0 || compared.previous.expense > 0);
  const change = (key: "income" | "expense" | "net") =>
    compared && hasPrevious
      ? {
          current: compared.current[key],
          previous: compared.previous[key],
          label: compared.label,
        }
      : null;
  const perUnit = `Thu và chi theo ${r.unit}`;
  const begun = r.series.slice(0, r.begun);
  const empty = r.entries.length === 0;

  return (
    <div className="space-y-3 pt-4 sm:space-y-4">
      <p className="hidden text-sm print:block">
        {range.label}
        {compared ? `, so với ${compared.label}` : ""}
      </p>

      {empty ? <EmptyPeriod label={range.label} /> : null}

      <div className={KPI_GRID}>
        <HeroCard
          label={
            current.net === 0
              ? "Còn lại sau khi chi"
              : current.net > 0
                ? "Còn lại sau khi chi (lãi)"
                : "Chi vượt thu (lỗ)"
          }
          value={current.net}
          change={change("net")}
          trend={r.cumulative.current}
          color="var(--foreground)"
          income={current.income}
          expense={current.expense}
        >
          <p className="mt-3 text-xs text-muted-foreground empty:hidden">
            {r.capital > 0
              ? `Trước đầu tư tài sản: ${formatVND(current.net + r.capital)}. `
              : ""}
            {compared && !hasPrevious
              ? `Chưa có số liệu ${compared.label}. `
              : ""}
            {r.later > 0
              ? `Gồm ${r.later} khoản ghi sau hôm nay, không tính khi so sánh.`
              : ""}
          </p>
        </HeroCard>
        <KpiCard
          label="Tổng thu"
          value={current.income}
          change={change("income")}
          trend={begun.map((d) => d.values[0])}
          color="var(--chart-1)"
        />
        <KpiCard
          label="Tổng chi"
          value={current.expense}
          change={change("expense")}
          upIsGood={false}
          trend={begun.map((d) => d.values[1])}
          color="var(--chart-2)"
        />
      </div>

      <div className={TILE_GRID}>
        <StatTile
          label="Thu trung bình/ngày"
          value={formatVND(Math.round(r.averageIncome))}
          hint={`${r.entries.length} khoản thu chi trong kỳ`}
        />
        <Suspense fallback={<FundTilesSkeleton />}>
          <FundTiles balances={balances} unpaid={unpaid} />
        </Suspense>
      </div>

      {!empty ? (
        <>
          <div className="grid gap-3 sm:gap-4 xl:grid-cols-3 print:grid-cols-3">
            <Card className="min-w-0 xl:col-span-2 print:col-span-2">
              <Tabs defaultValue="series" className="gap-4 sm:gap-6">
                <CardHeader className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1.5">
                    <CardTitle>Dòng tiền</CardTitle>
                    <CardDescription>{range.label}</CardDescription>
                  </div>
                  <TabsList className="print:hidden">
                    <TabsTrigger value="series">Theo {r.unit}</TabsTrigger>
                    <TabsTrigger value="cumulative">Cộng dồn</TabsTrigger>
                  </TabsList>
                </CardHeader>
                <CardContent>
                  <TabsContent value="series">
                    <ColumnChart
                      title={perUnit}
                      data={r.series}
                      series={FINANCE_SERIES}
                      showDifference
                    />
                  </TabsContent>
                  <TabsContent value="cumulative">
                    <CumulativeChart
                      title="Thu trừ chi, cộng dồn từ đầu kỳ"
                      from={r.cumulative.from}
                      days={daysBetween(range.from, range.to)}
                      current={r.cumulative.current}
                      previous={hasPrevious ? r.cumulative.previous : null}
                      previousLabel={compared?.label}
                    />
                  </TabsContent>
                </CardContent>
              </Tabs>
            </Card>
            {/* On a phone what stands out comes before the charts. */}
            <InsightsCard
              insights={r.insights}
              className="max-xl:order-first"
            />
          </div>

          <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-2 print:grid-cols-2">
            <BreakdownCard
              title="Tiền thu từ đâu"
              color="var(--chart-1)"
              views={[
                { name: "Nguồn thu", rows: r.incomeBy.category },
                { name: "Phương thức", rows: r.incomeBy.method },
              ]}
            />
            <BreakdownCard
              title="Tiền chi vào đâu"
              color="var(--chart-2)"
              upIsGood={false}
              views={[
                { name: "Hạng mục", rows: r.expenseBy.category },
                { name: "Bộ phận", rows: r.expenseBy.department },
              ]}
            />
          </div>
        </>
      ) : null}

      {/* For a year the main chart already shows these twelve months. */}
      {range.kind !== "year" ? (
        <Card>
          <CardHeader>
            <CardTitle>Xu hướng 12 tháng</CardTitle>
          </CardHeader>
          <CardContent>
            <ColumnChart
              title="Thu và chi 12 tháng"
              data={r.trend}
              series={FINANCE_SERIES}
              showDifference
            />
          </CardContent>
        </Card>
      ) : null}

      {!empty ? (
        <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-2 print:grid-cols-2">
          <TopCard title="Khoản thu lớn nhất" entries={r.top.income} />
          <TopCard title="Khoản chi lớn nhất" entries={r.top.expense} />
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Bảng thu chi theo tháng</CardTitle>
          <CardDescription>
            {range.kind === "month"
              ? `6 tháng, đến ${range.label.toLowerCase()}.`
              : `${range.label}. Chỉ tính các ngày trong kỳ.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <MonthTable matrix={r.matrix} />
        </CardContent>
      </Card>
    </div>
  );
}

function TopCard({
  title,
  entries,
}: {
  title: string;
  entries: Parameters<typeof EntryLines>[0]["entries"];
}) {
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {entries.length > 0 ? (
          <EntryLines entries={entries} />
        ) : (
          <p className="py-4 text-sm text-muted-foreground">
            Chưa có số liệu trong kỳ này.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function EmptyPeriod({ label }: { label: string }) {
  return (
    <Card className="print:hidden">
      <CardHeader>
        <CardTitle>{label} chưa có khoản thu chi nào</CardTitle>
        <CardDescription>
          Ghi khoản đầu tiên, báo cáo sẽ tự cập nhật.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex gap-2">
        <Button asChild>
          <NavLink href="/finance/incomes">Ghi khoản thu</NavLink>
        </Button>
        <Button asChild variant="outline">
          <NavLink href="/finance/expenses">Ghi khoản chi</NavLink>
        </Button>
      </CardContent>
    </Card>
  );
}

export function ReportSkeleton() {
  return (
    <Loading className="space-y-3 pt-4 sm:space-y-4">
      <div className={KPI_GRID}>
        <Skeleton className="col-span-2 h-53 rounded-xl sm:h-55" />
        <Skeleton className="h-36 rounded-xl xl:h-full" />
        <Skeleton className="h-36 rounded-xl xl:h-full" />
      </div>
      <div className={TILE_GRID}>
        <StatTilesSkeleton count={1} hint="h-8" />
        <FundTilesSkeleton />
      </div>
      <div className="grid gap-3 sm:gap-4 xl:grid-cols-3">
        <CardSkeleton className="xl:col-span-2" bodyClassName="h-96 sm:h-86" />
        <CardSkeleton className="max-xl:order-first" bodyClassName="h-16" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <CardSkeleton bodyClassName="h-72" />
        <CardSkeleton bodyClassName="h-72" />
      </div>
    </Loading>
  );
}
