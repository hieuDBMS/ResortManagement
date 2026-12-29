import { prefetch } from "next/cache";

import { BarList, type BarDatum } from "@/components/charts/bar-list";
import { CardLink } from "@/components/dashboard/card-link";
import { MonthTrend } from "@/components/dashboard/month-trend";
import { TodayCard } from "@/components/dashboard/today-card";
import { LoadError } from "@/components/finance/load-error";
import {
  Loading,
  Skeleton,
  StatTilesSkeleton,
} from "@/components/manager/skeletons";
import { StatTile } from "@/components/manager/stat-tile";
import { getCurrentUser } from "@/lib/auth";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { hasBase } from "@/lib/finance/analysis";
import { getBalances, getToday } from "@/lib/finance/data";
import { loadFinanceOverview } from "@/lib/finance/overview";
import { REPORT_PATH } from "@/lib/finance/range";
import { sumBy } from "@/lib/finance/report";
import { resultName } from "@/lib/finance/result";
import { formatCompactVND } from "@/lib/format";
import { can } from "@/lib/permissions";

/**
 * The parts of the overview that come from finance_entries. Each loads by itself, but
 * they share one read, so they show the same figures at the same moment.
 */

/** Null for who may not read finance: the database answers them with nothing, not "no". */
async function readOverview() {
  const [user, today] = await Promise.all([getCurrentUser(), getToday()]);
  return can(user.role, "readFinance") ? loadFinanceOverview(today) : null;
}

const GRID = "grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4";
/** Beside the four tiles on a wide screen, above them on the others. */
const LEAD = "col-span-2 md:col-span-4 xl:col-span-2 xl:row-span-2";

/** Today, and the month so far against the same days of last month (FR-D01, FR-D11). */
export async function FinanceOverview() {
  await prefetch(); // Query only when the user heads here, not for every link.
  const [overview, balances] = await Promise.all([
    readOverview(),
    getBalances(),
  ]);
  if (!overview) return null;
  if (overview.error !== null) return <LoadError message={overview.error} />;
  const o = overview.data;
  const against = (
    key: "income" | "expense" | "net",
    as?: "percent" | "result",
  ) =>
    hasBase(o)
      ? {
          change: {
            current: o.toDate[key],
            previous: o.previous[key],
            period: o.comparePeriod,
            as,
          },
        }
      : { hint: `Chưa có số liệu ${o.comparePeriod}` };
  const funds = balances.data;

  return (
    <div className={GRID}>
      <TodayCard days={o.days} average={o.average} className={LEAD} />
      <StatTile
        href="/finance/incomes"
        label="Thu tháng này"
        value={formatCompactVND(o.current.income)}
        {...against("income")}
      />
      <StatTile
        href="/finance/expenses"
        label="Chi tháng này"
        value={formatCompactVND(o.current.expense)}
        upIsGood={false}
        {...against("expense")}
      />
      <StatTile
        href={REPORT_PATH}
        label={`${resultName(o.current.net)} tháng này`}
        value={formatCompactVND(Math.abs(o.current.net))}
        {...against("net", "result")}
      />
      <StatTile
        href="/finance/accounts"
        label="Số dư các quỹ"
        value={
          funds
            ? formatCompactVND(funds.reduce((sum, a) => sum + a.balance, 0))
            : "—"
        }
        hint={
          funds
            ? `Hiện tại, trong ${funds.length} tài khoản`
            : "Chưa đọc được số dư."
        }
      />
    </div>
  );
}

export function FinanceOverviewSkeleton() {
  return (
    <Loading className={GRID}>
      <Skeleton className={`h-82 rounded-2xl sm:h-71 short:h-65 ${LEAD}`} />
      {[1, 2, 3, 4].map((i) => (
        <StatTilesSkeleton key={i} count={1} hint="h-10.5 xl:h-7" />
      ))}
    </Loading>
  );
}

/** Six months next to each other (FR-D03). A month opens in the report. */
export async function TrendCard({ className }: { className?: string }) {
  await prefetch();
  const data = (await readOverview())?.data;
  if (!data) return null; // The first card says what went wrong.
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Thu và chi 6 tháng gần nhất</CardTitle>
        <CardDescription>Tháng này tính đến hôm nay.</CardDescription>
        <CardAction>
          <CardLink href={REPORT_PATH}>Báo cáo</CardLink>
        </CardAction>
      </CardHeader>
      <CardContent>
        <MonthTrend
          data={data.monthly}
          months={data.months.map((month) => month.key)}
        />
      </CardContent>
    </Card>
  );
}

/** How guests paid this month (FR-D02). */
export async function MethodsCard({ className }: { className?: string }) {
  await prefetch();
  const data = (await readOverview())?.data;
  if (!data) return null;
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Thu theo phương thức</CardTitle>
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
  const data = (await readOverview())?.data;
  if (!data) return null;
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Chi theo hạng mục</CardTitle>
        <CardDescription>{data.period.label}</CardDescription>
        <CardAction>
          <CardLink href={`${REPORT_PATH}?view=phan-tich`}>Phân tích</CardLink>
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
