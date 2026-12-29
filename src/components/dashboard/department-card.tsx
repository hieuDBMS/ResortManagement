import { prefetch } from "next/cache";

import { CardLink } from "@/components/dashboard/card-link";
import { MonthResult } from "@/components/dashboard/month-result";
import { SettleButton } from "@/components/dashboard/settle-button";
import { DetailsRow, Parts } from "@/components/dashboard/share-row";
import { largestOf, ResultBars, ResultText } from "@/components/finance/result";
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
import { getSheet } from "@/lib/attendance/data";
import { monthsToShow, payGlance } from "@/lib/attendance/pay-glance";
import { getCurrentUser } from "@/lib/auth";
import { dayMonth, WEEKDAY_NAMES, weekdayOf } from "@/lib/calendar";
import { owedByMonth, SETTLED, type OwedMonth } from "@/lib/finance/boss";
import { getExpenses, getOwed, getToday } from "@/lib/finance/data";
import {
  departmentBook,
  type DepartmentDay,
  type DepartmentMonth,
} from "@/lib/finance/department-book";
import { loadFinanceOverview } from "@/lib/finance/overview";
import { monthPeriod } from "@/lib/finance/period";
import { REPORT_PATH } from "@/lib/finance/range";
import { hasWages } from "@/lib/finance/result";
import { formatVND } from "@/lib/format";
import { can } from "@/lib/permissions";

/**
 * Profit or loss of every department this month (FR-D14, FR-D15): the garden, the ponds, the
 * chickens and the ducks beside the restaurant. A department opens to its days and what was
 * bought. Above them is what the boss has to pay back, as only the restaurant has funds
 * (FR-F30), and below them the month as a whole, before and after the pay.
 */
export async function DepartmentCard({ className }: { className?: string }) {
  await prefetch();
  const [user, today] = await Promise.all([getCurrentUser(), getToday()]);
  if (!can(user.role, "readFinance")) return null;
  const month = monthPeriod(today.slice(0, 7));
  const [overview, expenses, owed, wages] = await Promise.all([
    loadFinanceOverview(today),
    getExpenses(month.key),
    getOwed(),
    can(user.role, "readPeople") ? readPay(month.key, today) : null,
  ]);
  const error = overview.error ?? expenses.error ?? owed.error;
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Lãi lỗ theo bộ phận</CardTitle>
        <CardDescription>
          {month.label} · bấm vào để xem từng ngày
        </CardDescription>
        <CardAction>
          <CardLink href={REPORT_PATH}>Báo cáo</CardLink>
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
              departments={departmentBook(overview.data!.month, expenses.data!)}
            />
            {overview.data!.month.length > 0 ? (
              <MonthResult
                name={month.label.toLowerCase()}
                net={overview.data!.current.net}
                wages={
                  hasWages(overview.data!.month)
                    ? "recorded"
                    : (wages ?? "unknown")
                }
              />
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** The pay of the month so far; null while nobody is marked or no pay can be worked out. */
async function readPay(month: string, today: string) {
  const { data } = await getSheet(month, today);
  const marked = data && monthsToShow(data, null);
  const pay = marked && payGlance(marked.shown);
  return pay && pay.total !== null
    ? { label: `Lương (${pay.status.label.toLowerCase()})`, amount: pay.total }
    : null;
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
  departments: DepartmentMonth[];
}) {
  if (departments.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        Tháng này chưa có khoản thu chi nào.
      </p>
    );
  }
  const largest = largestOf(departments);
  return (
    <ul
      aria-label="Lãi lỗ theo bộ phận"
      className="-my-2 divide-y divide-border/60"
    >
      {departments.map((row) => (
        <DetailsRow
          key={row.name}
          summary={
            <>
              <span className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate font-medium">{row.name}</span>
                <ResultText net={row.net} shared={row.shared} />
              </span>
              <ResultBars row={row} largest={largest} />
              <Parts
                of={[
                  row.incomes > 0 ? `${row.incomes} khoản thu` : null,
                  row.lines > 0 ? `${row.lines} mục chi` : null,
                  `${row.days.length} ngày có ghi`,
                ].filter((part) => part !== null)}
              />
            </>
          }
        >
          {row.days.map((day) => (
            <DayItem key={day.date} day={day} shared={row.shared} />
          ))}
        </DetailsRow>
      ))}
    </ul>
  );
}

/** One day of a department: its result, what it is made of and what was bought. */
function DayItem({ day, shared }: { day: DepartmentDay; shared: boolean }) {
  const { income, incomes, expense, what, more } = day;
  return (
    <li className="border-t border-dashed py-2 text-sm">
      <span className="flex items-baseline justify-between gap-3">
        <span>
          {WEEKDAY_NAMES[weekdayOf(day.date)]}, {dayMonth(day.date)}
        </span>
        {expense === 0 || income === 0 ? (
          <span className="whitespace-nowrap tabular-nums">
            <span className="text-muted-foreground">
              {income > 0 ? "Thu" : "Chi"}
            </span>{" "}
            <span className="font-semibold">{formatVND(income + expense)}</span>
          </span>
        ) : (
          <ResultText net={income - expense} shared={shared} />
        )}
      </span>
      <Parts
        className="mt-0.5"
        of={[
          incomes > 0 && expense > 0 ? `Thu ${formatVND(income)}` : null,
          incomes > 0 ? `${incomes} khoản thu` : null,
          incomes > 0 && expense > 0 ? `Chi ${formatVND(expense)}` : null,
        ].filter((part) => part !== null)}
      />
      {what.length > 0 ? (
        <span className="mt-0.5 block text-xs text-pretty text-muted-foreground tabular-nums">
          {what.join(" · ")}
          {more > 0 ? ` · và ${more} mục khác` : null}
        </span>
      ) : null}
    </li>
  );
}
