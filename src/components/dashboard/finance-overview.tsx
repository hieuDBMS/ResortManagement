import { prefetch } from "next/cache";

import { BarList, type BarDatum } from "@/components/charts/bar-list";
import { CardLink } from "@/components/dashboard/card-link";
import { MonthTrend } from "@/components/dashboard/month-trend";
import { getCurrentUser } from "@/lib/auth";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { BOOKS } from "@/lib/finance/books";
import { getToday } from "@/lib/finance/data";
import { loadFinanceOverview } from "@/lib/finance/overview";
import { inRange, monthlySeries, sumBy } from "@/lib/finance/report";
import { can } from "@/lib/permissions";

/**
 * The parts of the overview that come from finance_entries, all of them of the restaurant:
 * the other areas have their own reports (FR-F29). Each loads by itself, but they share one
 * read with the board, so they show the same figures at the same moment.
 */

/** Null for who may not read finance: the database answers them with nothing, not "no". */
async function readOverview() {
  const [user, today] = await Promise.all([getCurrentUser(), getToday()]);
  if (!can(user.role, "readFinance")) return null;
  const { data } = await loadFinanceOverview(today);
  if (!data) return null; // ResultBoard says what went wrong.
  const { period, months, entries } = data;
  return {
    period,
    months,
    entries: entries.resort,
    month: inRange(entries.resort, period.from, period.to),
  };
}

/** Six months next to each other (FR-D03). A month opens in the report. */
export async function TrendCard({ className }: { className?: string }) {
  await prefetch();
  const data = await readOverview();
  if (!data) return null;
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Nhà hàng: thu, chi 6 tháng</CardTitle>
        <CardDescription>Tháng này tính đến hôm nay.</CardDescription>
        <CardAction>
          <CardLink href={BOOKS.resort.report.href}>Báo cáo</CardLink>
        </CardAction>
      </CardHeader>
      <CardContent>
        <MonthTrend
          data={monthlySeries(data.entries, data.months)}
          months={data.months.map((month) => month.key)}
        />
      </CardContent>
    </Card>
  );
}

/** How guests paid this month (FR-D02). */
export async function MethodsCard({ className }: { className?: string }) {
  await prefetch();
  const data = await readOverview();
  if (!data) return null;
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Nhà hàng: cách khách trả</CardTitle>
        <CardDescription>{data.period.label}</CardDescription>
        <CardAction>
          <CardLink href="/finance/incomes">Khoản thu</CardLink>
        </CardAction>
      </CardHeader>
      <CardContent>
        <BarList
          title="Thu theo phương thức thanh toán"
          data={sumBy(data.month, "income", (e) => e.payment_method)}
          empty="Tháng này chưa có khoản thu nào."
        />
      </CardContent>
    </Card>
  );
}

/** Where this month's money went (FR-D11). */
export async function SpendingCard({ className }: { className?: string }) {
  await prefetch();
  const data = await readOverview();
  if (!data) return null;
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Nhà hàng: chi theo hạng mục</CardTitle>
        <CardDescription>{data.period.label}</CardDescription>
        <CardAction>
          <CardLink href={`${BOOKS.resort.report.href}?view=phan-tich`}>
            Phân tích
          </CardLink>
        </CardAction>
      </CardHeader>
      <CardContent>
        <BarList
          title="Chi theo hạng mục"
          color="var(--chart-2)"
          data={largest(sumBy(data.month, "expense", (e) => e.category))}
          empty="Tháng này chưa có khoản chi nào."
        />
      </CardContent>
    </Card>
  );
}

const SHOWN = 5;

/** The largest ones, and the rest together, so that the shares are of everything. */
function largest(rows: BarDatum[]): BarDatum[] {
  if (rows.length <= SHOWN + 1) return rows;
  const rest = rows.slice(SHOWN);
  return [
    ...rows.slice(0, SHOWN),
    {
      label: `${rest.length} hạng mục khác`,
      value: rest.reduce((sum, row) => sum + row.value, 0),
    },
  ];
}
