import { Suspense } from "react";

import { ColumnChart } from "@/components/charts/column-chart";
import { EntryLines } from "@/components/finance/report/entry-lines";
import { MoneyFlowCard } from "@/components/finance/report/money-flow";
import {
  Purchases,
  PurchasesSkeleton,
} from "@/components/finance/report/purchases";
import { RatiosCard } from "@/components/finance/report/ratios-card";
import { Sales, SalesSkeleton } from "@/components/finance/report/sales";
import { CardSkeleton } from "@/components/manager/skeletons";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  costRatios,
  hasBase,
  leftOutNote,
  moneyFlow,
} from "@/lib/finance/analysis";
import {
  bookFacts,
  weekdayIncome,
  weekendIncome,
} from "@/lib/finance/day-book";
import type { Comparison, ReportRange } from "@/lib/finance/range";
import { FINANCE_SERIES } from "@/lib/finance/report";
import type { FinanceReport } from "@/lib/finance/report-data";
import { formatCompactVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/** What was sold, what was bought, and from whom: three cards. */
const ITEMS_GRID =
  "grid items-start gap-3 sm:gap-4 lg:grid-cols-2 lg:max-xl:*:last:col-span-2 xl:grid-cols-3 print:grid-cols-2";

/** "Phân tích" (FR-D10): where money came from and went, costs, what was sold and bought. */
export function AnalysisPart({
  report,
  range,
  comparison,
}: {
  report: FinanceReport;
  range: ReportRange;
  comparison: Comparison;
}) {
  const { incomeBy, expenseBy, compared, steadyDays } = report;
  const ratios = costRatios(incomeBy.category, expenseBy.category);
  const weekdays = weekdayIncome(steadyDays);
  return (
    <>
      <div className="grid items-start gap-3 sm:gap-4 xl:grid-cols-3 print:grid-cols-3">
        <div
          className={cn(
            "min-w-0",
            ratios.length > 0
              ? "xl:col-span-2 print:col-span-2"
              : "xl:col-span-3 print:col-span-3",
          )}
        >
          <MoneyFlowCard
            steps={moneyFlow(incomeBy.category, expenseBy.category)}
          />
        </div>
        {ratios.length > 0 ? (
          <RatiosCard
            ratios={ratios}
            compared={compared && hasBase(compared) ? compared.label : null}
          />
        ) : null}
      </div>

      <div className={ITEMS_GRID}>
        <Suspense fallback={<SalesSkeleton />}>
          <Sales report={report} range={range} comparison={comparison} />
        </Suspense>
        <Suspense fallback={<PurchasesSkeleton />}>
          <Purchases report={report} range={range} comparison={comparison} />
        </Suspense>
      </div>

      <div
        className={cn(
          "grid items-start gap-3 sm:gap-4 lg:grid-cols-2",
          weekdays ? "xl:grid-cols-3 print:grid-cols-3" : "print:grid-cols-2",
        )}
      >
        {weekdays ? (
          <Card className="lg:max-xl:col-span-2 print:col-span-1">
            <CardHeader>
              <CardTitle>Thu theo thứ trong tuần</CardTitle>
              <CardDescription>
                {[
                  weekendSentence(weekendIncome(steadyDays)),
                  leftOutNote(report.leftOut),
                ].join(" ")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ColumnChart
                title="Thu trung bình một ngày theo thứ"
                data={weekdays}
                series={FINANCE_SERIES.slice(0, 1)}
                height={200}
                summary={{
                  label: "Mọi ngày",
                  values: [Math.round(bookFacts(steadyDays).average.income)],
                }}
              />
            </CardContent>
          </Card>
        ) : null}
        <TopCard title="Khoản thu lớn nhất" entries={report.top.income} />
        <TopCard title="Khoản chi lớn nhất" entries={report.top.expense} />
      </div>
    </>
  );
}

function weekendSentence(
  income: { weekend: number; weekday: number } | null,
): string {
  if (!income) return "Trung bình một ngày.";
  const { weekend, weekday } = income;
  const text = `Một ngày cuối tuần thu ${formatCompactVND(Math.round(weekend))}, ngày thường ${formatCompactVND(Math.round(weekday))}`;
  if (weekday <= 0 || weekend / weekday < 1.1) return `${text}.`;
  const times = (weekend / weekday).toLocaleString("vi-VN", {
    maximumFractionDigits: 1,
  });
  return `${text}: gấp ${times} lần.`;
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

export function AnalysisSkeleton() {
  return (
    <>
      <div className="grid gap-3 sm:gap-4 xl:grid-cols-3">
        <CardSkeleton className="xl:col-span-2" bodyClassName="h-110" />
        <CardSkeleton bodyClassName="h-80" />
      </div>
      <div className={ITEMS_GRID}>
        <SalesSkeleton />
        <PurchasesSkeleton />
      </div>
    </>
  );
}
