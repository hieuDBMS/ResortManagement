import { redirect } from "next/navigation";
import { Suspense } from "react";

import { LoadError } from "@/components/finance/load-error";
import { PaperActions } from "@/components/finance/report/paper-actions";
import { PeriodPaper } from "@/components/finance/report/period-paper";
import { FinanceReadersOnly } from "@/components/manager/no-access";
import {
  ControlSkeleton,
  Loading,
  Skeleton,
} from "@/components/manager/skeletons";
import { getCurrentUser } from "@/lib/auth";
import { BOOKS, type FinanceBook } from "@/lib/finance/books";
import { loadReportParts } from "@/lib/finance/period-sheet-data";
import { parseCompare, reportQuery } from "@/lib/finance/range";
import { readRange, type MonthSearchParams } from "@/lib/finance/read-period";
import { can } from "@/lib/permissions";

type Props = { book: FinanceBook; searchParams: MonthSearchParams };

/** The report of one day or one week, laid out for a sheet of A4 (FR-D12). */
export function SheetScreen({ book, searchParams }: Props) {
  return (
    <div className="mx-auto max-w-4xl print:max-w-none">
      <h1 className="sr-only">Báo cáo ngày, tuần</h1>
      <Suspense fallback={<PaperSkeleton />}>
        <SheetContent book={book} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SheetContent({ book, searchParams }: Props) {
  const [{ range, comparison, today }, user, params] = await Promise.all([
    readRange(searchParams),
    getCurrentUser(),
    searchParams,
  ]);
  if (!can(user.role, "readFinance")) return <FinanceReadersOnly />;
  const query = reportQuery(range.query, parseCompare(params));
  const { data, error } = await loadReportParts(
    book,
    range,
    comparison,
    today,
    can(user.role, "readPeople"),
  );
  if (error !== null) return <LoadError message={error} />;
  const back = `${BOOKS[book].report.href}?${query}`;
  // A month or longer is read on the screen of the report.
  if (!data.sheet) redirect(back);
  return (
    <>
      <PaperActions
        backHref={back}
        query={query}
        fileName={data.sheet.title.replaceAll("/", "-")}
      />
      <PeriodPaper sheet={data.sheet} today={today} />
    </>
  );
}

function PaperSkeleton() {
  return (
    <Loading>
      <div className="mb-4 flex justify-end gap-2">
        <ControlSkeleton className="w-24" />
        <ControlSkeleton className="w-34" />
      </div>
      <Skeleton className="h-[80svh]" />
    </Loading>
  );
}
