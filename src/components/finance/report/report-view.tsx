import { Suspense } from "react";

import { LoadError } from "@/components/finance/load-error";
import {
  AnalysisPart,
  AnalysisSkeleton,
} from "@/components/finance/report/analysis-part";
import {
  DayBookProvider,
  type DayBook,
} from "@/components/finance/report/day-book";
import { OneDay } from "@/components/finance/report/day-sheet";
import {
  DaysPart,
  DaysSkeleton,
  OneDaySkeleton,
} from "@/components/finance/report/days-part";
import {
  MonthsPart,
  MonthsSkeleton,
} from "@/components/finance/report/months-part";
import {
  OverviewPart,
  OverviewSkeleton,
} from "@/components/finance/report/overview-part";
import {
  PartSkeleton,
  ReportSection,
} from "@/components/finance/report/report-bar";
import { NavLink } from "@/components/manager/nav-link";
import { FinanceReadersOnly } from "@/components/manager/no-access";
import { Loading } from "@/components/manager/skeletons";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth";
import { BOOKS, type FinanceBook } from "@/lib/finance/books";
import {
  getBalances,
  getExpensesBetween,
  getSoldItems,
  getSoldTotals,
  getUnpaidExpenses,
} from "@/lib/finance/data";
import { dayDetails, toBookEntry } from "@/lib/finance/day-book";
import { opensDays } from "@/lib/finance/range";
import { readRange, type MonthSearchParams } from "@/lib/finance/read-period";
import { loadFinanceReport } from "@/lib/finance/report-data";
import { targetMonths } from "@/lib/finance/target";
import { loadTarget } from "@/lib/finance/target-data";
import { can } from "@/lib/permissions";
import { getPhotos } from "@/lib/receipts/data";

/** The finance report (FR-D05 – FR-D10) of a book for the period in the URL, all its parts. */
export async function ReportView({
  book,
  searchParams,
}: {
  book: FinanceBook;
  searchParams: MonthSearchParams;
}) {
  const { range, comparison, today } = await readRange(searchParams);
  // Started together; the report does not wait for these.
  const balances = BOOKS[book].funds ? getBalances() : null;
  const sold = balances ? null : getSoldTotals(book, range.from, range.to);
  const unpaid = getUnpaidExpenses(book);
  const withDays = opensDays(range);
  const details = withDays
    ? Promise.all([
        getExpensesBetween(book, range.from, range.to),
        getSoldItems(book, range.from, range.to),
        getPhotos("income", range.from, range.to),
        getPhotos("expense", range.from, range.to),
      ]).then(([bought, sold, ofIncomes, ofExpenses]) =>
        bought.data && sold.data
          ? dayDetails(bought.data, sold.data, {
              ...ofIncomes.data,
              ...ofExpenses.data,
            })
          : null,
      )
    : null;
  const [loaded, user] = await Promise.all([
    loadFinanceReport(book, range, comparison, today),
    getCurrentUser(),
  ]);
  if (!can(user.role, "readFinance")) {
    // The period, the parts and the Excel file step aside with it.
    return (
      <div data-no-access>
        <FinanceReadersOnly />
      </div>
    );
  }
  if (loaded.error !== null) return <LoadError message={loaded.error} />;

  const report = loaded.data;
  const empty = report.entries.length === 0;
  const target =
    can(user.role, "readPeople") &&
    targetMonths(range, today, report).length > 0
      ? loadTarget(report, range, today)
      : null;
  const days: DayBook = {
    today,
    days: report.days,
    average: report.dayFacts.average,
    entries: withDays ? report.entries.map(toBookEntry) : null,
    details,
  };

  return (
    <DayBookProvider book={days}>
      {/* While another period loads, the old one steps back a little. */}
      <div className="space-y-3 pt-4 transition-opacity duration-0 sm:space-y-4 loading:opacity-60 loading:delay-150">
        <p className="hidden text-sm print:block">
          {range.label}
          {report.compared ? `, so với ${report.compared.label}` : ""}
        </p>
        {empty ? <EmptyPeriod book={book} label={range.label} /> : null}
        <ReportSection part="tong-quan">
          <OverviewPart
            report={report}
            range={range}
            today={today}
            balances={balances}
            sold={sold}
            unpaid={unpaid}
            target={target}
          />
        </ReportSection>
        {!empty ? (
          <>
            <ReportSection part="ngay" kind={range.kind}>
              {range.kind === "day" ? (
                <OneDay book={days} />
              ) : (
                <DaysPart report={report} range={range} today={today} />
              )}
            </ReportSection>
            <ReportSection part="phan-tich">
              <AnalysisPart
                report={report}
                range={range}
                comparison={comparison}
              />
            </ReportSection>
          </>
        ) : null}
        <ReportSection part="thang">
          <MonthsPart report={report} range={range} today={today} />
        </ReportSection>
      </div>
    </DayBookProvider>
  );
}

function EmptyPeriod({ book, label }: { book: FinanceBook; label: string }) {
  const { incomes, expenses } = BOOKS[book];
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
          <NavLink href={incomes.href}>Ghi khoản thu</NavLink>
        </Button>
        <Button asChild variant="outline">
          <NavLink href={expenses.href}>Ghi khoản chi</NavLink>
        </Button>
      </CardContent>
    </Card>
  );
}

export function ReportSkeleton({ book }: { book: FinanceBook }) {
  return (
    <Loading className="space-y-3 pt-4 sm:space-y-4">
      {/* The address is not known yet in the part that is built ahead. */}
      <Suspense fallback={<OverviewSkeleton book={book} />}>
        <PartSkeleton
          parts={{
            "tong-quan": <OverviewSkeleton book={book} />,
            ngay: <DaysSkeleton />,
            "phan-tich": <AnalysisSkeleton />,
            thang: <MonthsSkeleton />,
          }}
          oneDay={<OneDaySkeleton />}
        />
      </Suspense>
    </Loading>
  );
}
