import { Suspense } from "react";

import { CumulativeChart } from "@/components/charts/cumulative-chart";
import { BreakdownCard } from "@/components/finance/report/breakdown-card";
import { FlowChart } from "@/components/finance/report/flow-chart";
import {
  FundsTile,
  FundTilesSkeleton,
  SoldTile,
  UnpaidTile,
} from "@/components/finance/report/funds";
import { InsightsCard } from "@/components/finance/report/insights-card";
import { ResultList } from "@/components/finance/result";
import { HeroCard, KpiCard } from "@/components/finance/report/kpi-card";
import {
  TargetPart,
  TargetSkeleton,
} from "@/components/finance/report/target-card";
import {
  CardSkeleton,
  PanelSkeleton,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { driverOf, hasBase } from "@/lib/finance/analysis";
import { BOOKS, type FinanceBook } from "@/lib/finance/books";
import type {
  getBalances,
  getSoldTotals,
  getUnpaidExpenses,
} from "@/lib/finance/data";
import { daysBetween, isRunning, type ReportRange } from "@/lib/finance/range";
import type { FinanceReport } from "@/lib/finance/report-data";
import {
  hasWages,
  resultName,
  resultsByDepartment,
  resultText,
} from "@/lib/finance/result";
import type { loadTarget } from "@/lib/finance/target-data";
import { formatVND } from "@/lib/format";

const KPI_GRID =
  "grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 print:grid-cols-4";
const TILE_GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4";

/** "Tổng quan": what came in, went out and is left, what stands out, and where it went. */
export function OverviewPart({
  report: r,
  range,
  today,
  balances,
  sold,
  unpaid,
  target,
}: {
  report: FinanceReport;
  range: ReportRange;
  today: string;
  /** Not awaited here: the report does not wait for the fund figures. */
  balances: ReturnType<typeof getBalances> | null;
  /** What was sold, for a book without funds. */
  sold: ReturnType<typeof getSoldTotals> | null;
  unpaid: ReturnType<typeof getUnpaidExpenses>;
  /** Null where there is none, or not for this reader to know. */
  target: ReturnType<typeof loadTarget> | null;
}) {
  const { current, compared } = r;
  const comparable = hasBase(compared);
  const change = (key: "income" | "expense" | "net") =>
    compared && comparable
      ? {
          current: compared.current[key],
          previous: compared.previous[key],
          label: compared.label,
        }
      : null;
  const results = resultsByDepartment(r);
  const notes = [
    r.capital > 0
      ? `Trước đầu tư tài sản: ${resultText(current.net + r.capital).toLowerCase()}.`
      : null,
    // Of a day or a week nobody expects the pay.
    BOOKS[r.book].staff &&
    current.expense > 0 &&
    !["day", "week"].includes(range.kind) &&
    !hasWages(r.entries)
      ? "Chưa có khoản lương nào trong chi."
      : null,
    compared && !comparable ? `Chưa có số liệu ${compared.label}.` : null,
    r.later > 0
      ? `Gồm ${r.later} khoản ghi sau hôm nay, không tính khi so sánh.`
      : null,
  ].filter(Boolean);

  return (
    <>
      <div className={KPI_GRID}>
        <HeroCard
          label={`${resultName(current.net)} (thu − chi)`}
          value={current.net}
          change={change("net")}
          income={current.income}
          expense={current.expense}
        >
          {notes.length > 0 ? (
            <p className="mt-3 text-xs text-muted-foreground">
              {notes.join(" ")}
            </p>
          ) : null}
        </HeroCard>
        <KpiCard
          label="Tổng thu"
          value={current.income}
          change={change("income")}
          driver={comparable ? driverOf(r.incomeBy.category) : null}
          color="var(--chart-1)"
        />
        <KpiCard
          label="Tổng chi"
          value={current.expense}
          change={change("expense")}
          driver={comparable ? driverOf(r.expenseBy.category) : null}
          upIsGood={false}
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
          {balances ? <FundsTile balances={balances} /> : null}
          {sold ? <SoldTile sold={sold} /> : null}
          <UnpaidTile href={BOOKS[r.book].expenses.href} unpaid={unpaid} />
        </Suspense>
      </div>

      {target ? (
        <Suspense
          fallback={<TargetSkeleton running={isRunning(range, today)} />}
        >
          <TargetPart target={target} />
        </Suspense>
      ) : null}

      {r.entries.length > 0 ? (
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
                    <FlowChart
                      title={`Thu và chi theo ${r.unit}`}
                      data={r.series}
                      buckets={r.buckets}
                      unit={r.unit}
                      today={today}
                    />
                  </TabsContent>
                  <TabsContent value="cumulative">
                    <CumulativeChart
                      title="Lãi lỗ cộng dồn từ đầu kỳ"
                      from={r.cumulative.from}
                      days={daysBetween(range.from, range.to)}
                      current={r.cumulative.current}
                      previous={comparable ? r.cumulative.previous : null}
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

          {results.length > 1 ? (
            <Card className="min-w-0">
              <CardHeader>
                <CardTitle>Lãi lỗ theo bộ phận</CardTitle>
                <CardDescription>
                  Thu và chi đã ghi của từng bộ phận.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ResultList results={results} />
              </CardContent>
            </Card>
          ) : null}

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
                BOOKS[r.book].departments
                  ? { name: "Bộ phận", rows: r.expenseBy.department }
                  : { name: "Ai trả", rows: r.expenseBy.payer },
              ]}
            />
          </div>
        </>
      ) : null}
    </>
  );
}

export function OverviewSkeleton({ book }: { book: FinanceBook }) {
  return (
    <>
      <div className={KPI_GRID}>
        <PanelSkeleton feature className="col-span-2 h-52 sm:h-55" />
        <PanelSkeleton className="h-43.5 sm:h-37.5 xl:h-full" />
        <PanelSkeleton className="h-43.5 sm:h-37.5 xl:h-full" />
      </div>
      <div className={TILE_GRID}>
        <StatTilesSkeleton count={1} hint="h-8 xl:h-4" />
        <FundTilesSkeleton />
      </div>
      {BOOKS[book].target ? <TargetSkeleton /> : null}
      <div className="grid gap-3 sm:gap-4 xl:grid-cols-3">
        <CardSkeleton className="xl:col-span-2" bodyClassName="h-96 sm:h-86" />
        <CardSkeleton className="max-xl:order-first" bodyClassName="h-52" />
      </div>
      {BOOKS[book].divided === "departments" ? (
        <CardSkeleton bodyClassName="h-35 md:h-15.5" description />
      ) : null}
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        <CardSkeleton bodyClassName="h-72" />
        <CardSkeleton bodyClassName="h-72" />
      </div>
    </>
  );
}
