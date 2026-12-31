import { DayCalendar } from "@/components/finance/report/day-calendar";
import { DayFacts } from "@/components/finance/report/day-facts";
import { DayLedger } from "@/components/finance/report/day-ledger";
import {
  CardSkeleton,
  PanelSkeleton,
  TableSkeleton,
} from "@/components/manager/skeletons";
import { monthsOf, opensDays, type ReportRange } from "@/lib/finance/range";
import type { FinanceReport } from "@/lib/finance/report-data";
import { cn } from "@/lib/utils";

/** "Theo ngày" (FR-D09): the days as a calendar, what they say together, and one line each. */
export function DaysPart({
  report,
  range,
  today,
}: {
  report: FinanceReport;
  range: ReportRange;
  today: string;
}) {
  // One month leaves room for the facts at its side.
  const beside = monthsOf(range).length === 1;
  return (
    <>
      <div
        className={cn(
          "grid gap-3 sm:gap-4",
          beside && "xl:grid-cols-3 print:grid-cols-3",
        )}
      >
        <DayCalendar
          range={range}
          days={report.days}
          today={today}
          small={!opensDays(range)}
          className={cn(beside && "xl:col-span-2 print:col-span-2")}
        />
        <DayFacts
          facts={report.dayFacts}
          className={cn(
            "grid-cols-2 lg:grid-cols-4",
            beside && "xl:grid-cols-1 print:grid-cols-1",
          )}
        />
      </div>
      <DayLedger days={report.days} today={today} />
    </>
  );
}

/** A report of one day: what came in beside what went out. */
export const OneDaySkeleton = () => (
  <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-2">
    <PanelSkeleton lines={6} className="h-104" />
    <PanelSkeleton lines={2} className="h-60" />
  </div>
);

export function DaysSkeleton() {
  return (
    <>
      <div className="grid gap-3 sm:gap-4 xl:grid-cols-3">
        <CardSkeleton className="xl:col-span-2" bodyClassName="h-101 sm:h-97" />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-1">
          {[0, 1, 2, 3].map((i) => (
            <PanelSkeleton key={i} className="h-28 xl:h-full" />
          ))}
        </div>
      </div>
      <TableSkeleton rows={10} />
    </>
  );
}
