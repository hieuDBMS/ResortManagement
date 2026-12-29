import { prefetch } from "next/cache";

import { CardLink } from "@/components/dashboard/card-link";
import { SettleButton } from "@/components/dashboard/settle-button";
import { ShareItem, ShareRow } from "@/components/dashboard/share-row";
import { RetryButton } from "@/components/manager/retry-button";
import { StatusBadge } from "@/components/manager/status-badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth";
import { dayMonth, WEEKDAY_NAMES, weekdayOf } from "@/lib/calendar";
import { owedByMonth, SETTLED, type OwedMonth } from "@/lib/finance/boss";
import { getExpenses, getOwed, getToday } from "@/lib/finance/data";
import {
  spendingByDepartment,
  type DepartmentSpending,
} from "@/lib/finance/department-spending";
import { monthPeriod } from "@/lib/finance/period";
import { formatVND } from "@/lib/format";
import { can } from "@/lib/permissions";

/**
 * What every department spent this month (FR-D14): the garden, the ponds, the chickens and
 * the ducks beside the restaurant. A department opens to its days and what was bought.
 * Above them is what the boss has to pay back, as only the restaurant has funds (FR-F30).
 */
export async function DepartmentCard({ className }: { className?: string }) {
  await prefetch();
  const [user, today] = await Promise.all([getCurrentUser(), getToday()]);
  if (!can(user.role, "readFinance")) return null;
  const month = monthPeriod(today.slice(0, 7));
  const [expenses, owed] = await Promise.all([
    getExpenses(month.key),
    getOwed(),
  ]);
  const error = expenses.error ?? owed.error;
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Chi theo bộ phận</CardTitle>
        <CardDescription>
          {month.label} · bấm vào để xem từng ngày
        </CardDescription>
        <CardAction>
          <CardLink href="/finance/expenses">Khoản chi</CardLink>
        </CardAction>
      </CardHeader>
      <CardContent>
        {error !== null ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{error}</p>
            <RetryButton />
          </div>
        ) : (
          <>
            <OwedMonths
              months={owedByMonth(owed.data!)}
              settled={expenses
                .data!.filter(({ account }) => account === SETTLED)
                .reduce((sum, { amount }) => sum + amount, 0)}
              thisMonth={month.key}
              canSettle={user.isManager}
            />
            <DepartmentList
              departments={spendingByDepartment(expenses.data!)}
            />
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** What the boss has to pay back, one box a month; nothing when there is nothing to say. */
export function OwedMonths({
  months,
  settled,
  thisMonth,
  canSettle,
}: {
  months: OwedMonth[];
  /** What was paid back of this month already. */
  settled: number;
  /** "2026-12" */
  thisMonth: string;
  canSettle: boolean;
}) {
  if (months.length === 0 && settled === 0) return null;
  return (
    <div className="mb-4 space-y-3">
      {months.map(({ month, total, count, departments }) => {
        const label = monthPeriod(month).label.toLowerCase();
        return (
          <section
            key={month}
            aria-label={`Chờ sếp trả ${label}`}
            className="rounded-xl border bg-muted/40 p-3 sm:px-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-xs text-muted-foreground">
                  Chờ sếp trả {label}
                </h3>
                <p className="text-xl font-semibold whitespace-nowrap tabular-nums">
                  {formatVND(total)}
                </p>
              </div>
              {canSettle ? (
                <SettleButton
                  month={month}
                  total={total}
                  count={count}
                  running={month === thisMonth}
                />
              ) : null}
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 border-t pt-3 text-sm sm:grid-cols-4">
              {departments.map(({ name, total }) => (
                <div key={name} className="min-w-0">
                  <dt className="truncate text-xs text-muted-foreground">
                    {name}
                  </dt>
                  <dd className="font-medium whitespace-nowrap tabular-nums">
                    {formatVND(total)}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        );
      })}
      {settled > 0 ? (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <StatusBadge label="Sếp đã trả" tone="good" />
          <span className="tabular-nums">
            {formatVND(settled)} của{" "}
            {monthPeriod(thisMonth).label.toLowerCase()}
          </span>
        </p>
      ) : null}
    </div>
  );
}

export function DepartmentList({
  departments,
}: {
  departments: DepartmentSpending[];
}) {
  if (departments.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        Tháng này chưa có khoản chi nào.
      </p>
    );
  }
  return (
    <ul
      aria-label="Chi theo bộ phận"
      className="-my-2 divide-y divide-border/60"
    >
      {departments.map(({ id, name, total, share, lines, days }) => (
        <ShareRow
          key={id}
          name={name}
          amount={total}
          share={share}
          detail={[`${days.length} ngày có chi`, `${lines} mục chi`]}
        >
          {days.map((day) => (
            <ShareItem
              key={day.date}
              title={`${WEEKDAY_NAMES[weekdayOf(day.date)]}, ${dayMonth(day.date)}`}
              amount={day.total}
            >
              <span className="mt-0.5 block text-xs text-pretty text-muted-foreground tabular-nums">
                {day.what.join(" · ")}
                {day.more > 0 ? ` · và ${day.more} mục khác` : null}
              </span>
            </ShareItem>
          ))}
        </ShareRow>
      ))}
    </ul>
  );
}
