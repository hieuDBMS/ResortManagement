import { Suspense } from "react";

import { ExpensesView } from "@/components/finance/expenses-view";
import { ListSummary } from "@/components/finance/list-parts";
import { ListSkeleton } from "@/components/finance/list-skeleton";
import { LoadError } from "@/components/finance/load-error";
import { PeriodNav, PeriodNavSkeleton } from "@/components/finance/period-nav";
import { readPeriod, type MonthSearchParams } from "@/lib/finance/read-period";
import { FinanceReadersOnly } from "@/components/manager/no-access";
import { PageHeader } from "@/components/manager/page-header";
import { PeriodMove } from "@/components/manager/period-move";
import { Skeleton } from "@/components/manager/skeletons";
import { StatusBadge } from "@/components/manager/status-badge";
import { getCurrentUser } from "@/lib/auth";
import { EXPENSE_STATUS } from "@/lib/domain";
import { BOOKS, type FinanceBook } from "@/lib/finance/books";
import { getCatalogs, getExpenses } from "@/lib/finance/data";
import { dayFacts } from "@/lib/finance/day-groups";
import { defaultDateFor } from "@/lib/finance/period";
import type { ExpenseRow } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";
import { can } from "@/lib/permissions";
import { getPictureBook } from "@/lib/receipts/data";

type Props = { book: FinanceBook; searchParams: MonthSearchParams };

/** The expenses of one book, a month at a time (FR-E02). */
export function ExpensesScreen({ book, searchParams }: Props) {
  const { href, title, description } = BOOKS[book].expenses;
  return (
    <>
      <PageHeader title={title} description={description} />
      <div className="space-y-4">
        <Suspense fallback={<PeriodNavSkeleton />}>
          <PeriodNav basePath={href} />
        </Suspense>
        <Suspense
          fallback={
            <ListSkeleton chipRows={2}>
              <Skeleton className="h-10 sm:hidden pointer-coarse:h-12" />
            </ListSkeleton>
          }
        >
          <ExpensesContent book={book} searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

const sum = (rows: ExpenseRow[]) =>
  rows.reduce((total, row) => total + row.amount, 0);

async function ExpensesContent({ book, searchParams }: Props) {
  const { period, today } = await readPeriod(searchParams);
  const [expenses, catalogs, user, pictures] = await Promise.all([
    getExpenses(book, period.key),
    getCatalogs(book),
    getCurrentUser(),
    getPictureBook("expense", period.from, period.to),
  ]);
  if (!can(user.role, "readFinance")) return <FinanceReadersOnly />;
  if (expenses.error !== null || catalogs.error !== null) {
    return <LoadError message={(expenses.error ?? catalogs.error)!} />;
  }

  const paid = expenses.data.filter((row) => row.status === "paid");
  const unpaid = expenses.data.filter((row) => row.status === "draft");

  return (
    <PeriodMove at={period.key} className="space-y-4">
      <ListSummary
        label={`Đã chi ${period.label.toLowerCase()}`}
        total={sum(paid)}
        hint={`${paid.length} khoản đã chi`}
        aside={
          unpaid.length > 0 ? (
            <div className="text-sm sm:text-right">
              <StatusBadge {...EXPENSE_STATUS.draft} />
              <p className="mt-1 font-semibold whitespace-nowrap">
                {formatVND(sum(unpaid))}
              </p>
              <p className="text-xs text-muted-foreground">
                {unpaid.length} khoản chưa trả tiền
              </p>
            </div>
          ) : null
        }
        facts={dayFacts(
          paid.map((row) => ({ date: row.expense_date, amount: row.amount })),
          period,
          today,
        )}
      />
      <ExpensesView
        rows={expenses.data}
        catalogs={catalogs.data}
        pictures={pictures}
        canEdit={user.isManager}
        defaultDate={defaultDateFor(period, today)}
        today={today}
      />
    </PeriodMove>
  );
}
