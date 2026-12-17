import type { Metadata } from "next";
import { Suspense } from "react";

import { BarList } from "@/components/charts/bar-list";
import { ExpensesView } from "@/components/finance/expenses-view";
import { LoadError, TableSkeleton } from "@/components/finance/load-error";
import { PeriodNav } from "@/components/finance/period-nav";
import { PageHeader } from "@/components/manager/page-header";
import { StatTile } from "@/components/manager/stat-tile";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { defaultDateFor, parsePeriod } from "@/lib/finance/period";
import {
  financeContext,
  listExpenses,
  loadCatalogs,
} from "@/lib/finance/queries";
import { sumBy } from "@/lib/finance/report";
import type { ExpenseRow } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";

export const metadata: Metadata = { title: "Khoản chi · ResortManagement" };

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function ExpensesPage({ searchParams }: Props) {
  return (
    <>
      <PageHeader
        title="Khoản chi"
        description="Nháp → chờ duyệt → đã duyệt → đã chi. Chỉ khoản “Đã chi” mới trừ vào quỹ và tính vào tổng chi. Xóa một khoản chi là hủy có lý do."
      />
      <Suspense fallback={<TableSkeleton />}>
        <ExpensesContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const sum = (rows: ExpenseRow[]) =>
  rows.reduce((total, row) => total + row.amount, 0);

async function ExpensesContent({ searchParams }: Props) {
  const { supabase, isManager, today } = await financeContext();
  const period = parsePeriod((await searchParams).month, today);
  const [expenses, catalogs] = await Promise.all([
    listExpenses(supabase, { period }),
    loadCatalogs(supabase),
  ]);
  if (expenses.error !== null || catalogs.error !== null) {
    return <LoadError message={(expenses.error ?? catalogs.error)!} />;
  }

  const paid = expenses.data
    .filter((row) => row.status === "paid")
    .map((row) => ({ ...row, kind: "expense" as const }));
  const pending = expenses.data.filter(
    (row) => row.status === "pending_approval",
  );
  const approved = expenses.data.filter((row) => row.status === "approved");

  return (
    <div className="space-y-4">
      <PeriodNav
        period={period}
        basePath="/finance/expenses"
        currentKey={today.slice(0, 7)}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label={`Đã chi ${period.label.toLowerCase()}`}
          value={formatVND(sum(paid))}
          hint={`${paid.length} khoản đã chi`}
        />
        <StatTile
          label="Chờ duyệt"
          value={formatVND(sum(pending))}
          hint={`${pending.length} khoản, từ ${formatVND(catalogs.data.approvalThreshold)} cần quản lý duyệt`}
        />
        <StatTile
          label="Đã duyệt, chưa chi"
          value={formatVND(sum(approved))}
          hint={`${approved.length} khoản sắp phải chi`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Đã chi theo hạng mục</CardTitle>
          </CardHeader>
          <CardContent>
            <BarList
              title="Đã chi theo hạng mục"
              data={sumBy(paid, "expense", (row) => row.category)}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Đã chi theo bộ phận</CardTitle>
          </CardHeader>
          <CardContent>
            <BarList
              title="Đã chi theo bộ phận"
              data={sumBy(paid, "expense", (row) => row.department)}
            />
          </CardContent>
        </Card>
      </div>

      <ExpensesView
        rows={expenses.data}
        catalogs={catalogs.data}
        canEdit={isManager}
        defaultDate={defaultDateFor(period, today)}
      />
    </div>
  );
}
