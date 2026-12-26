import type { Metadata } from "next";
import { Suspense } from "react";

import { IncomesView } from "@/components/finance/incomes-view";
import { ListSkeleton } from "@/components/finance/list-skeleton";
import { ListSummary } from "@/components/finance/list-parts";
import { LoadError } from "@/components/finance/load-error";
import { PeriodNav, PeriodNavSkeleton } from "@/components/finance/period-nav";
import { readPeriod, type MonthSearchParams } from "@/lib/finance/read-period";
import { FinanceReadersOnly } from "@/components/manager/no-access";
import { PageHeader } from "@/components/manager/page-header";
import { getCurrentUser } from "@/lib/auth";
import { getCatalogs, getIncomes } from "@/lib/finance/data";
import { dayFacts } from "@/lib/finance/day-groups";
import { defaultDateFor } from "@/lib/finance/period";
import { getSaleDocuments, getSaleStock } from "@/lib/inventory/data";
import { getDishes } from "@/lib/menu/data";
import { can } from "@/lib/permissions";
import { getPictureBook } from "@/lib/receipts/data";

export const metadata: Metadata = { title: "Khoản thu · Retreat Tây Ninh" };

type Props = { searchParams: MonthSearchParams };

export default function IncomesPage({ searchParams }: Props) {
  return (
    <>
      <PageHeader
        title="Khoản thu"
        description="Mọi khoản tiền vào: tiền phòng, nhà hàng, bán lúa, cá, tôm và các nguồn khác. Khoản đã xóa không khôi phục được."
      />
      <div className="space-y-4">
        <Suspense fallback={<PeriodNavSkeleton />}>
          <PeriodNav basePath="/finance/incomes" />
        </Suspense>
        <Suspense fallback={<ListSkeleton chipRows={2} />}>
          <IncomesContent searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function IncomesContent({ searchParams }: Props) {
  const { period, today } = await readPeriod(searchParams);
  const [incomes, catalogs, user, dishes, stock, sold, pictures] =
    await Promise.all([
      getIncomes(period.key),
      getCatalogs(),
      getCurrentUser(),
      getDishes(),
      getSaleStock(),
      getSaleDocuments(period.key),
      getPictureBook("income", period.from, period.to),
    ]);
  if (!can(user.role, "readFinance")) return <FinanceReadersOnly />;
  if (incomes.error !== null || catalogs.error !== null) {
    return <LoadError message={(incomes.error ?? catalogs.error)!} />;
  }

  const posted = incomes.data.filter((row) => !row.void_reason);
  return (
    <div className="space-y-4">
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
        stock={sold.error === null ? stock.data : null}
        saleDocuments={sold.data ?? []}
        pictures={pictures}
        canEdit={user.isManager}
        defaultDate={defaultDateFor(period, today)}
        today={today}
      />
    </div>
  );
}
