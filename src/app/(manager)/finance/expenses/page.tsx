import type { Metadata } from "next";
import { Suspense } from "react";

import { ExpensesView } from "@/components/finance/expenses-view";
import { ListSummary } from "@/components/finance/list-parts";
import { ListSkeleton } from "@/components/finance/list-skeleton";
import { LoadError } from "@/components/finance/load-error";
import { PeriodNav, PeriodNavSkeleton } from "@/components/finance/period-nav";
import { readPeriod, type MonthSearchParams } from "@/lib/finance/read-period";
import { FinanceReadersOnly } from "@/components/manager/no-access";
import { PageHeader } from "@/components/manager/page-header";
import { Skeleton } from "@/components/manager/skeletons";
import { StatusBadge } from "@/components/manager/status-badge";
import { getCurrentUser } from "@/lib/auth";
import { EXPENSE_STATUS } from "@/lib/domain";
import { getCatalogs, getExpenses } from "@/lib/finance/data";
import { dayFacts } from "@/lib/finance/day-groups";
import { defaultDateFor } from "@/lib/finance/period";
import type { ExpenseRow } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";
import { can } from "@/lib/permissions";
import { getPictureBook } from "@/lib/receipts/data";

export const metadata: Metadata = { title: "Khoản chi · Retreat Tây Ninh" };

type Props = { searchParams: MonthSearchParams };

export default function ExpensesPage({ searchParams }: Props) {
  return (
    <>
      <PageHeader
        title="Khoản chi"
        description="Chỉ khoản “Đã chi” mới trừ vào quỹ và tính vào tổng chi. Khoản đã xóa không khôi phục được."
      />
      <div className="space-y-4">
        <Suspense fallback={<PeriodNavSkeleton />}>
          <PeriodNav basePath="/finance/expenses" />
        </Suspense>
        <Suspense
          fallback={
            <ListSkeleton chipRows={2}>
              <Skeleton className="h-10 sm:hidden pointer-coarse:h-12" />
            </ListSkeleton>
          }
        >
          <ExpensesContent searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

const sum = (rows: ExpenseRow[]) =>
  rows.reduce((total, row) => total + row.amount, 0);

async function ExpensesContent({ searchParams }: Props) {
  const { period, today } = await readPeriod(searchParams);
  const [expenses, catalogs, user, pictures] = await Promise.all([
    getExpenses(period.key),
    getCatalogs(),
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
    <div className="space-y-4">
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
    </div>
  );
}
