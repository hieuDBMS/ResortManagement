import { Suspense } from "react";

import { IncomesView } from "@/components/finance/incomes-view";
import { ListSkeleton } from "@/components/finance/list-skeleton";
import { ListSummary } from "@/components/finance/list-parts";
import { LoadError } from "@/components/finance/load-error";
import { PeriodNav, PeriodNavSkeleton } from "@/components/finance/period-nav";
import { readPeriod, type MonthSearchParams } from "@/lib/finance/read-period";
import { FinanceReadersOnly } from "@/components/manager/no-access";
import { PageHeader } from "@/components/manager/page-header";
import { PeriodMove } from "@/components/manager/period-move";
import { getCurrentUser } from "@/lib/auth";
import { BOOKS, type FinanceBook } from "@/lib/finance/books";
import { getCatalogs, getIncomes } from "@/lib/finance/data";
import { dayFacts } from "@/lib/finance/day-groups";
import { defaultDateFor } from "@/lib/finance/period";
import { getSaleDocuments, getSaleStock } from "@/lib/inventory/data";
import { getDishes } from "@/lib/menu/data";
import { can } from "@/lib/permissions";
import { getPictureBook } from "@/lib/receipts/data";

type Props = { book: FinanceBook; searchParams: MonthSearchParams };

/** The incomes of one book, a month at a time (FR-F06). */
export function IncomesScreen({ book, searchParams }: Props) {
  const { href, title, description } = BOOKS[book].incomes;
  return (
    <>
      <PageHeader title={title} description={description} />
      <div className="space-y-4">
        <Suspense fallback={<PeriodNavSkeleton />}>
          <PeriodNav basePath={href} />
        </Suspense>
        <Suspense fallback={<ListSkeleton chipRows={2} />}>
          <IncomesContent book={book} searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function IncomesContent({ book, searchParams }: Props) {
  const { period, today } = await readPeriod(searchParams);
  // Dishes and drinks are sold by the resort: a kilo of fish leaves no stock.
  const { stock: hasStock } = BOOKS[book];
  const [incomes, catalogs, user, dishes, stock, sold, pictures] =
    await Promise.all([
      getIncomes(book, period.key),
      getCatalogs(book),
      getCurrentUser(),
      hasStock ? getDishes() : [],
      hasStock ? getSaleStock() : null,
      hasStock ? getSaleDocuments(period.key) : null,
      getPictureBook("income", period.from, period.to),
    ]);
  if (!can(user.role, "readFinance")) return <FinanceReadersOnly />;
  if (incomes.error !== null || catalogs.error !== null) {
    return <LoadError message={(incomes.error ?? catalogs.error)!} />;
  }

  const posted = incomes.data.filter((row) => !row.void_reason);
  return (
    <PeriodMove at={period.key} className="space-y-4">
      <ListSummary
        label={`Tổng thu ${period.label.toLowerCase()}`}
        total={posted.reduce((sum, row) => sum + row.amount, 0)}
        hint={`${posted.length} khoản đã ghi sổ`}
        facts={dayFacts(
          posted.map((row) => ({ date: row.income_date, amount: row.amount })),
          period,
          today,
        )}
      />
      <IncomesView
        rows={incomes.data}
        catalogs={catalogs.data}
        dishes={user.isManager ? dishes : []}
        // Without the stock the list of incomes still works; it only says nothing of it.
        stock={sold?.error === null ? (stock?.data ?? null) : null}
        saleDocuments={sold?.data ?? []}
        pictures={pictures}
        canEdit={user.isManager}
        defaultDate={defaultDateFor(period, today)}
        today={today}
      />
    </PeriodMove>
  );
}
