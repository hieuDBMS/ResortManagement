import { prefetch } from "next/cache";

import { CardLink } from "@/components/dashboard/card-link";
import { ShareItem, ShareRow } from "@/components/dashboard/share-row";
import { RetryButton } from "@/components/manager/retry-button";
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
import { getExpenses, getToday } from "@/lib/finance/data";
import {
  spendingByDepartment,
  type DepartmentSpending,
} from "@/lib/finance/department-spending";
import { monthPeriod } from "@/lib/finance/period";
import { can } from "@/lib/permissions";

/**
 * What every department spent this month (FR-D14): the garden, the ponds, the chickens and
 * the ducks beside the restaurant. A department opens to its days and what was bought.
 */
export async function DepartmentCard({ className }: { className?: string }) {
  await prefetch();
  const [user, today] = await Promise.all([getCurrentUser(), getToday()]);
  if (!can(user.role, "readFinance")) return null;
  const month = monthPeriod(today.slice(0, 7));
  const expenses = await getExpenses(month.key);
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
        {expenses.error !== null ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{expenses.error}</p>
            <RetryButton />
          </div>
        ) : (
          <DepartmentList departments={spendingByDepartment(expenses.data)} />
        )}
      </CardContent>
    </Card>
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
