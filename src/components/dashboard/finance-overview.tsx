import { prefetch } from "next/cache";

import { BarList } from "@/components/charts/bar-list";
import { ColumnChart } from "@/components/charts/column-chart";
import { CardLink } from "@/components/dashboard/card-link";
import { LoadError } from "@/components/finance/load-error";
import {
  CardSkeleton,
  Loading,
  StatTilesSkeleton,
} from "@/components/manager/skeletons";
import { StatTile } from "@/components/manager/stat-tile";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getBalances, getToday } from "@/lib/finance/data";
import { loadFinanceOverview } from "@/lib/finance/overview";
import { parsePeriod } from "@/lib/finance/period";
import { FINANCE_SERIES, sumBy } from "@/lib/finance/report";
import { formatCompactVND, percentChange } from "@/lib/format";

/** Month-to-date income, expenses and profit (FR-D01–D03), from finance_entries. */
export async function FinanceOverview() {
  await prefetch(); // Query only when the user heads here, not for every link.
  const today = await getToday();
  const period = parsePeriod(undefined, today);
  const [overview, balances] = await Promise.all([
    loadFinanceOverview(period, today),
    getBalances(),
  ]);
  const error = overview.error ?? balances.error;
  if (error) return <LoadError message={error} />;
  const o = overview.data!;
  const totalFunds = balances.data!.reduce((sum, a) => sum + a.balance, 0);
  const change = (a: number, b: number) => ({
    ratio: percentChange(a, b),
    period: o.comparePeriod,
  });

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label={`Doanh thu ${period.label.toLowerCase()}`}
          value={formatCompactVND(o.current.income)}
          change={change(o.current.income, o.previous.income)}
        />
        <StatTile
          label={`Chi phí ${period.label.toLowerCase()}`}
          value={formatCompactVND(o.current.expense)}
          upIsGood={false}
          change={change(o.current.expense, o.previous.expense)}
        />
        <StatTile
          label={`Lợi nhuận ${period.label.toLowerCase()}`}
          value={formatCompactVND(o.current.net)}
          change={change(o.current.net, o.previous.net)}
        />
        <StatTile
          label="Tổng số dư các quỹ"
          value={formatCompactVND(totalFunds)}
          hint={`${balances.data!.length} tài khoản: tiền mặt, ngân hàng, ví, OTA`}
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Thu và chi 6 tháng gần nhất</CardTitle>
            <CardDescription>Tháng này tính đến hôm nay.</CardDescription>
            <CardAction>
              <CardLink href="/finance/reports">Báo cáo thu chi</CardLink>
            </CardAction>
          </CardHeader>
          <CardContent>
            <ColumnChart
              title="Thu và chi theo tháng"
              data={o.monthly}
              series={FINANCE_SERIES}
              showDifference
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Thu theo phương thức thanh toán</CardTitle>
            <CardDescription>{period.label}, tất cả nguồn thu.</CardDescription>
          </CardHeader>
          <CardContent>
            <BarList
              title="Thu theo phương thức thanh toán"
              data={sumBy(o.month, "income", (e) => e.payment_method)}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}

export function FinanceOverviewSkeleton() {
  return (
    <Loading className="space-y-4">
      <StatTilesSkeleton count={4} className="sm:grid-cols-2 xl:grid-cols-4" />
      <div className="grid gap-4 xl:grid-cols-3">
        <CardSkeleton className="xl:col-span-2" bodyClassName="h-64" />
        <CardSkeleton bodyClassName="h-64" />
      </div>
    </Loading>
  );
}
