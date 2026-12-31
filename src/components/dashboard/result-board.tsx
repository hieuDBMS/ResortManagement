import { prefetch } from "next/cache";

import { AREA_GRID } from "@/components/dashboard/area-grid";
import { Board, type Area } from "@/components/dashboard/board";
import type { Pay } from "@/components/dashboard/month-result";
import type { Foot } from "@/components/dashboard/result-card";
import { LoadError } from "@/components/finance/load-error";
import {
  Loading,
  PanelSkeleton,
  Skeleton,
} from "@/components/manager/skeletons";
import { getSheet } from "@/lib/attendance/data";
import { monthsToShow, payGlance } from "@/lib/attendance/pay-glance";
import { getCurrentUser } from "@/lib/auth";
import {
  BOOK_ORDER,
  BOOKS,
  type ByBook,
  type FinanceBook,
} from "@/lib/finance/books";
import {
  getBalances,
  getBought,
  getDepartments,
  getOwed,
  getToday,
} from "@/lib/finance/data";
import { bookFacts, dayTotals } from "@/lib/finance/day-book";
import { departmentDays } from "@/lib/finance/department-book";
import { loadFinanceOverview } from "@/lib/finance/overview";
import { monthPeriod } from "@/lib/finance/period";
import { addDays } from "@/lib/finance/range";
import { hasWages } from "@/lib/finance/result";
import { can } from "@/lib/permissions";

const GRID = "grid gap-3 sm:gap-4 xl:grid-cols-3";

/** What an ordinary day is: the thirty days before today. */
const AVERAGE_DAYS = 30;

/**
 * What the overview opens with (FR-D16): income, expenses and profit or loss of every area,
 * each by itself (FR-F29), for one day, week or month chosen in one place. All days of the
 * last six months go along, added up per department, so that a choice needs no other request.
 */
export async function ResultBoard() {
  await prefetch(); // Query only when the user heads here, not for every link.
  const [user, today] = await Promise.all([getCurrentUser(), getToday()]);
  if (!can(user.role, "readFinance")) return null;
  const month = monthPeriod(today.slice(0, 7));
  const before = monthPeriod(month.prev);
  const [overview, bought, balances, owed, pay] = await Promise.all([
    loadFinanceOverview(today),
    getBought(before.from, month.to),
    getBalances(),
    getOwed(),
    can(user.role, "readPeople") ? readPay([before.key, month.key], today) : [],
  ]);
  if (overview.error !== null) return <LoadError message={overview.error} />;
  const { entries, since, months } = overview.data;

  /** The money of the resort lies in funds; the other areas have the boss (FR-F30). */
  function footOf(book: FinanceBook): Foot | null {
    if (BOOKS[book].funds) {
      return balances.data
        ? {
            label: "Số dư các quỹ",
            amount: balances.data.reduce(
              (sum, { balance }) => sum + balance,
              0,
            ),
            href: "/finance/accounts",
          }
        : null;
    }
    const waiting = owed.data?.filter((row) => row.book === book);
    return waiting
      ? {
          label: "Chờ sếp trả",
          amount: waiting.reduce((sum, { amount }) => sum + amount, 0),
          href: BOOKS[book].expenses.href,
        }
      : null;
  }

  function areaOf(book: FinanceBook): Area {
    const all = entries[book];
    return {
      days: departmentDays(
        book,
        all,
        // Without them a day names its expenses instead of the things bought.
        bought.data ?? {},
        before.from,
      ),
      // Of the days before today, so that a morning is not set against itself.
      average: bookFacts(
        dayTotals(all, addDays(today, -AVERAGE_DAYS), addDays(today, -1)),
      ).average,
      pay: {
        ...Object.fromEntries(
          pay
            .filter((one) => one.book === book)
            .map(({ month, pay }) => [month, pay]),
        ),
        ...Object.fromEntries(
          months
            .filter(({ key }) =>
              hasWages(all.filter((row) => row.entry_date.startsWith(key))),
            )
            .map(({ key }) => [key, "recorded" as const]),
        ),
      },
      foot: footOf(book),
    };
  }

  return (
    <div className={GRID}>
      <Board
        today={today}
        since={since}
        areas={
          Object.fromEntries(
            BOOK_ORDER.map((book) => [book, areaOf(book)]),
          ) as ByBook<Area>
        }
      />
    </div>
  );
}

/**
 * The pay of these months in every area, by the department that people work in; without
 * the months of which no day is marked and the areas whose pay is not known.
 */
async function readPay(
  months: string[],
  today: string,
): Promise<Array<{ book: FinanceBook; month: string; pay: Pay }>> {
  const [departments, ...sheets] = await Promise.all([
    getDepartments(),
    ...months.map((key) => getSheet(key, today)),
  ]);
  if (departments.error !== null) return [];
  const books = new Map(departments.data.map(({ name, book }) => [name, book]));
  return sheets.flatMap(({ data }) => {
    const marked = data && monthsToShow(data, null);
    if (!marked) return [];
    const {
      month,
      status,
      href,
      departments: groups,
    } = payGlance(marked.shown);
    return BOOK_ORDER.flatMap((book) => {
      const known = groups.flatMap(({ name, total }) =>
        total !== null && (books.get(name) ?? "resort") === book ? total : [],
      );
      if (known.length === 0) return [];
      const amount = known.reduce((sum, total) => sum + total, 0);
      const label = `Lương (${status.label.toLowerCase()})`;
      return [{ book, month, pay: { label, amount, href } }];
    });
  });
}

export function ResultBoardSkeleton() {
  return (
    <Loading className={GRID}>
      <div className="space-y-2.5 sm:space-y-3 xl:col-span-3">
        <div className="flex items-center justify-between gap-3 tiny:flex-col tiny:items-stretch tiny:gap-2">
          <Skeleton className="ml-1 h-5 w-32" />
          <Skeleton className="h-10 w-50 rounded-full pointer-coarse:h-12 tiny:w-full" />
        </div>
        <div className={AREA_GRID}>
          {BOOK_ORDER.map((book) => (
            <PanelSkeleton
              key={book}
              className="h-26.5 first:h-19.5 sm:h-27.5 sm:first:h-20.5 xl:first:h-27.5 tiny:not-first:h-30.5 tiny:first:h-26.5"
            />
          ))}
        </div>
      </div>
      <PanelSkeleton feature className="h-104 sm:h-92 md:h-89 xl:h-178" />
      <PanelSkeleton
        lines={12}
        className="h-197 sm:h-186 xl:col-span-2 xl:h-178"
      />
    </Loading>
  );
}
