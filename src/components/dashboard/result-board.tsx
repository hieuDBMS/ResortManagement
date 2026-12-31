import { prefetch } from "next/cache";

import { Board } from "@/components/dashboard/board";
import type { Pay } from "@/components/dashboard/month-result";
import { LoadError } from "@/components/finance/load-error";
import { Loading, PanelSkeleton } from "@/components/manager/skeletons";
import { getSheet } from "@/lib/attendance/data";
import { monthsToShow, payGlance } from "@/lib/attendance/pay-glance";
import { getCurrentUser } from "@/lib/auth";
import { getBalances, getExpenses, getToday } from "@/lib/finance/data";
import { departmentDays } from "@/lib/finance/department-book";
import { loadFinanceOverview } from "@/lib/finance/overview";
import { monthPeriod } from "@/lib/finance/period";
import { hasWages } from "@/lib/finance/result";
import { can } from "@/lib/permissions";

const GRID = "grid gap-3 sm:gap-4 xl:grid-cols-3";

/**
 * What the overview opens with (FR-D16): income, expenses and profit or loss of the resort
 * and of every department, for one day, week or month chosen in one place. All days of the
 * last six months go along, added up per department, so that a choice needs no other request.
 */
export async function ResultBoard() {
  await prefetch(); // Query only when the user heads here, not for every link.
  const [user, today] = await Promise.all([getCurrentUser(), getToday()]);
  if (!can(user.role, "readFinance")) return null;
  const month = monthPeriod(today.slice(0, 7));
  const recent = [month.prev, month.key];
  const [overview, balances, pay, ...expenses] = await Promise.all([
    loadFinanceOverview(today),
    getBalances(),
    can(user.role, "readPeople") ? readPay(recent, today) : {},
    ...recent.map((key) => getExpenses("resort", key)),
  ]);
  if (overview.error !== null) return <LoadError message={overview.error} />;
  const { entries, fish, since, average, months } = overview.data;
  return (
    <div className={GRID}>
      <Board
        today={today}
        since={since}
        average={average}
        days={departmentDays(
          entries,
          // Without them a day names its expenses instead of the things bought.
          expenses.flatMap(({ data }) => data ?? []),
          monthPeriod(month.prev).from,
        )}
        fish={fish}
        pay={{
          ...pay,
          ...Object.fromEntries(
            months
              .filter(({ key }) =>
                hasWages(
                  entries.filter(({ entry_date }) =>
                    entry_date.startsWith(key),
                  ),
                ),
              )
              .map(({ key }) => [key, "recorded" as const]),
          ),
        }}
        funds={
          balances.data?.reduce((sum, { balance }) => sum + balance, 0) ?? null
        }
      />
    </div>
  );
}

/** The pay of these months by month; without those of which no day is marked. */
async function readPay(
  months: string[],
  today: string,
): Promise<Record<string, Pay>> {
  const sheets = await Promise.all(months.map((key) => getSheet(key, today)));
  return Object.fromEntries(
    sheets.flatMap(({ data }) => {
      const marked = data && monthsToShow(data, null);
      const pay = marked && payGlance(marked.shown);
      return pay && pay.total !== null
        ? [
            [
              pay.month,
              {
                label: `Lương (${pay.status.label.toLowerCase()})`,
                amount: pay.total,
                href: pay.href,
              },
            ],
          ]
        : [];
    }),
  );
}

export function ResultBoardSkeleton() {
  return (
    <Loading className={GRID}>
      <PanelSkeleton feature className="h-118 sm:h-105 xl:h-178" />
      <PanelSkeleton
        lines={12}
        className="h-197 sm:h-186 xl:col-span-2 xl:h-178"
      />
    </Loading>
  );
}
