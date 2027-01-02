import { prefetch } from "next/cache";

import { BarList } from "@/components/charts/bar-list";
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
import { loadFinanceOverview } from "@/lib/finance/overview";
import { readRange, type MonthSearchParams } from "@/lib/finance/read-period";
import { inRange, monthlySeries, sumBy } from "@/lib/finance/report";
import { can } from "@/lib/permissions";

/**
 * The parts of the overview that come from finance_entries, all of them of the resort:
 * the other areas have their own reports (FR-F29). Each loads by itself, but they share one
 * read with the board, so they show the same figures at the same moment, for the same period.
 */
type Props = { searchParams: MonthSearchParams; className?: string };

/** Null for who may not read finance: the database answers them with nothing, not "no". */
async function readOverview(searchParams: MonthSearchParams) {
  const [user, { range, today }] = await Promise.all([
    getCurrentUser(),
    readRange(searchParams),
  ]);
  if (!can(user.role, "readFinance")) return null;
  const { data } = await loadFinanceOverview(range, today);
  if (!data) return null; // ResultBoard says what went wrong.
  return { range, today, months: data.months, entries: data.entries.resort };
}

/** Six months next to each other, twelve for a year (FR-D03). A month opens in the report. */
export async function TrendCard({ searchParams, className }: Props) {
  await prefetch();
  const data = await readOverview(searchParams);
  if (!data) return null;
  const last = data.months.at(-1)!;
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Resort: thu, chi {data.months.length} tháng</CardTitle>
        <CardDescription>
          {data.today <= last.to
            ? "Tháng này tính đến hôm nay."
            : `Đến ${last.label.toLowerCase()}.`}
        </CardDescription>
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

/** How guests paid in the period (FR-D02). */
export async function MethodsCard({ searchParams, className }: Props) {
  await prefetch();
  const data = await readOverview(searchParams);
  if (!data) return null;
  const { range, today, entries } = data;
  const month = (range.to < today ? range.to : today).slice(0, 7);
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Resort: cách khách trả</CardTitle>
        <CardDescription>{range.label}</CardDescription>
        <CardAction>
          <CardLink href={`/finance/incomes?month=${month}`}>
            Khoản thu
          </CardLink>
        </CardAction>
      </CardHeader>
      <CardContent>
        <BarList
          title="Thu theo phương thức thanh toán"
          data={sumBy(
            inRange(entries, range.from, range.to),
            "income",
            (e) => e.payment_method,
          )}
          empty="Chưa có khoản thu nào."
        />
      </CardContent>
    </Card>
  );
}
