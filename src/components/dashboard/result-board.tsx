import { prefetch } from "next/cache";

import { AREA_GRID } from "@/components/dashboard/area-grid";
import { Board, type Area } from "@/components/dashboard/board";
import { BoardPeriodSkeleton } from "@/components/dashboard/board-period";
import type { Pay } from "@/components/dashboard/month-result";
import type { Foot } from "@/components/dashboard/result-card";
import { LoadError } from "@/components/finance/load-error";
import { Loading, PanelSkeleton } from "@/components/manager/skeletons";
import { getSheet } from "@/lib/attendance/data";
import { monthsToShow, payGlance } from "@/lib/attendance/pay-glance";
import { getCurrentUser } from "@/lib/auth";
import { boardWindow, namedFrom } from "@/lib/finance/board";
import {
  BOOK_ORDER,
  BOOKS,
  type ByBook,
  type FinanceBook,
} from "@/lib/finance/books";
import { getBalances, getBought, getOwed } from "@/lib/finance/data";
import { bookFacts, dayTotals } from "@/lib/finance/day-book";
import { departmentDays } from "@/lib/finance/department-book";
import { loadFinanceOverview } from "@/lib/finance/overview";
import { monthPeriod } from "@/lib/finance/period";
import { addDays, monthsOf, type ReportRange } from "@/lib/finance/range";
import { readRange, type MonthSearchParams } from "@/lib/finance/read-period";
import { hasWages } from "@/lib/finance/result";
import { can } from "@/lib/permissions";

const GRID = "grid gap-3 sm:gap-4 xl:grid-cols-3";

/** What an ordinary day is: the thirty days before today, or before an older day. */
const AVERAGE_DAYS = 30;

/**
 * What the overview opens with (FR-D16): income, expenses and profit or loss of every area,
 * each by itself (FR-F29), for the period in the address. All days of the last six months go
 * along, added up per department, so that most choices show at once.
 */
export async function ResultBoard({
  searchParams,
}: {
  searchParams: MonthSearchParams;
}) {
  await prefetch(); // Query only when the user heads here, not for every link.
  const [user, { range, today }] = await Promise.all([
    getCurrentUser(),
    readRange(searchParams),
  ]);
  if (!can(user.role, "readFinance")) return null;
  const loaded = boardWindow(range, today);
  const named = namedFrom(range, today);
  const [overview, bought, balances, owed, pay] = await Promise.all([
    loadFinanceOverview(range, today),
    getBought(named, loaded.to),
    getBalances(),
    getOwed(),
    can(user.role, "readPeople")
      ? readPay(paidMonths(range, loaded, today), today)
      : [],
  ]);
  if (overview.error !== null) return <LoadError message={overview.error} />;
  const { entries } = overview.data;
  /** What an ordinary day is worked out from ends here. */
  const until =
    addDays(today, -AVERAGE_DAYS) < loaded.from || loaded.to < today
      ? range.from
      : today;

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
        named,
      ),
      // Of the days before today, so that a morning is not set against itself.
      average: bookFacts(
        dayTotals(all, addDays(until, -AVERAGE_DAYS), addDays(until, -1)),
      ).average,
      pay: {
        ...Object.fromEntries(
          pay
            .filter((one) => one.book === book)
            .map(({ month, pay }) => [month, pay]),
        ),
        ...Object.fromEntries(
          monthsOf(loaded)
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
        range={range}
        loaded={{ from: loaded.from, to: loaded.to }}
        areas={
          Object.fromEntries(
            BOOK_ORDER.map((book) => [book, areaOf(book)]),
          ) as ByBook<Area>
        }
      />
    </div>
  );
}

/** This month and the one before, and an older month that is shown; none that is not on the page. */
function paidMonths(
  range: ReportRange,
  loaded: { from: string; to: string },
  today: string,
): string[] {
  const now = monthPeriod(today.slice(0, 7));
  const keys = new Set([now.prev, now.key]);
  if (range.kind === "month" && range.from <= today) {
    keys.add(range.from.slice(0, 7));
  }
  return [...keys].sort().filter((key) => {
    const { from, to } = monthPeriod(key);
    return from >= loaded.from && to <= loaded.to;
  });
}

/**
 * The pay of these months in every area, by where people work; without
 * the months of which no day is marked and the areas whose pay is not known.
 */
async function readPay(
  months: string[],
  today: string,
): Promise<Array<{ book: FinanceBook; month: string; pay: Pay }>> {
  const sheets = await Promise.all(months.map((key) => getSheet(key, today)));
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
      const known = groups.flatMap((group) =>
        group.total !== null && group.book === book ? group.total : [],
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
        <BoardPeriodSkeleton />
        <div className={AREA_GRID}>
          {BOOK_ORDER.map((book) => (
            <PanelSkeleton
              key={book}
              className="h-26.5 first:h-19.5 sm:h-27.5 sm:first:h-20.5 xl:first:h-27.5 tiny:not-first:h-30.5 tiny:first:h-26.5"
            />
          ))}
        </div>
      </div>
      <PanelSkeleton feature className="h-103 sm:h-92 md:h-89 xl:h-125" />
      <PanelSkeleton
        lines={12}
        className="h-185 md:h-125 xl:col-span-2 tiny:h-195"
      />
    </Loading>
  );
}
