import type { Metadata } from "next";
import { Suspense } from "react";

import { BarList } from "@/components/charts/bar-list";
import { InvoicesView } from "@/components/finance/invoices-view";
import { LoadError, TableSkeleton } from "@/components/finance/load-error";
import { PeriodNav } from "@/components/finance/period-nav";
import { PageHeader } from "@/components/manager/page-header";
import { StatTile } from "@/components/manager/stat-tile";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { defaultDateFor, parsePeriod } from "@/lib/finance/period";
import {
  financeContext,
  listInvoices,
  listOpenInvoices,
  loadCatalogs,
} from "@/lib/finance/queries";
import { receivableAging } from "@/lib/finance/report";
import { formatPercent, formatVND } from "@/lib/format";

export const metadata: Metadata = { title: "Hóa đơn · ResortManagement" };

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function InvoicesPage({ searchParams }: Props) {
  return (
    <>
      <PageHeader
        title="Hóa đơn"
        description="Hóa đơn nhập tay: tiền phòng, dịch vụ và giảm giá. Thu tiền một hóa đơn sẽ tạo khoản thu tương ứng, nên số đã thu luôn khớp sổ thu."
      />
      <Suspense fallback={<TableSkeleton />}>
        <InvoicesContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function InvoicesContent({ searchParams }: Props) {
  const { supabase, isManager, today } = await financeContext();
  const period = parsePeriod((await searchParams).month, today);
  const [invoices, open, catalogs] = await Promise.all([
    listInvoices(supabase, period),
    listOpenInvoices(supabase),
    loadCatalogs(supabase),
  ]);
  const error = invoices.error ?? open.error ?? catalogs.error;
  if (error) return <LoadError message={error} />;

  const live = invoices.data!.filter((i) => i.status !== "void");
  const billed = live.reduce((sum, i) => sum + i.total, 0);
  const collected = live.reduce((sum, i) => sum + i.paid, 0);
  const receivable = open.data!.reduce((sum, i) => sum + i.total - i.paid, 0);

  return (
    <div className="space-y-4">
      <PeriodNav
        period={period}
        basePath="/invoices"
        currentKey={today.slice(0, 7)}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="grid gap-4 sm:grid-cols-3 lg:col-span-2 lg:grid-cols-1 xl:grid-cols-3">
          <StatTile
            label={`Đã lập ${period.label.toLowerCase()}`}
            value={formatVND(billed)}
            hint={`${live.length} hóa đơn`}
          />
          <StatTile
            label="Đã thu trên các hóa đơn này"
            value={formatVND(collected)}
            hint={
              billed > 0
                ? `${formatPercent(collected / billed)} giá trị`
                : undefined
            }
          />
          <StatTile
            label="Còn phải thu (mọi tháng)"
            value={formatVND(receivable)}
            hint={`${open.data!.length} hóa đơn chưa thu đủ`}
          />
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tuổi công nợ</CardTitle>
            <CardDescription>
              Số còn phải thu theo ngày lập hóa đơn.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <BarList
              title="Tuổi công nợ"
              data={receivableAging(open.data!, today)}
              empty="Không còn hóa đơn nào phải thu."
            />
          </CardContent>
        </Card>
      </div>

      <InvoicesView
        rows={invoices.data!}
        catalogs={catalogs.data!}
        canEdit={isManager}
        today={today}
        defaultDate={defaultDateFor(period, today)}
      />
    </div>
  );
}
