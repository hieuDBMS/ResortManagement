import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { ResultText } from "@/components/finance/result";
import { NavLink } from "@/components/manager/nav-link";
import { Button } from "@/components/ui/button";
import { dayMonth, WEEKDAY_NAMES, weekdayOf } from "@/lib/calendar";
import { BOOKS, expensesPath, type FinanceBook } from "@/lib/finance/books";
import type {
  DepartmentDay,
  DepartmentResult,
} from "@/lib/finance/department-book";
import { dayHref } from "@/lib/finance/range";
import { NO_DEPARTMENT } from "@/lib/finance/result";
import { formatVND } from "@/lib/format";

/** Links to the records of one part of an area, and its days with what was bought. */
export function AreaDays({
  book,
  part: { name, side, expense, sources, days },
  first,
}: {
  book: FinanceBook;
  /** With a day at least, the latest first. */
  part: DepartmentResult;
  /** Days that it starts with. */
  first: number;
}) {
  const [all, setAll] = useState(false);
  // The lists show one month: of a longer period the last one, and say so.
  const month = days[0].date.slice(0, 7);
  const which = days.at(-1)!.date.startsWith(month)
    ? null
    : `, tháng ${Number(month.slice(5))}`;
  return (
    <>
      <p className="mb-2 flex flex-wrap gap-2">
        {sources.map((source) => (
          <RecordsLink
            key={source}
            href={`${BOOKS[book].incomes.href}?month=${month}&source=${encodeURIComponent(source)}`}
          >
            Khoản thu {source}
            {which}
          </RecordsLink>
        ))}
        {expense > 0 ? (
          <RecordsLink
            href={expensesPath(
              book,
              month,
              side
                ? { category: name }
                : { department: name === NO_DEPARTMENT ? undefined : name },
            )}
          >
            Khoản chi{BOOKS[book].divided ? ` ${name}` : null}
            {which}
          </RecordsLink>
        ) : null}
      </p>
      <ul className="grid grid-cols-1 gap-x-8 @xl:grid-cols-2">
        {(all ? days : days.slice(0, first)).map((day) => (
          <DayItem key={day.date} book={book} day={day} />
        ))}
      </ul>
      {!all && days.length > first ? (
        <Button
          variant="outline"
          size="sm"
          className="mt-1"
          onClick={() => setAll(true)}
        >
          Xem cả {days.length} ngày
        </Button>
      ) : null}
    </>
  );
}

const RecordsLink = ({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) => (
  <NavLink
    href={href}
    className="inline-flex h-8 items-center gap-1 rounded-full border bg-card pr-2 pl-3 text-xs font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11 pointer-coarse:text-sm"
  >
    {children}
    <ChevronRight aria-hidden className="size-3.5 text-muted-foreground" />
  </NavLink>
);

/** One day of a department, with what was bought; it opens that day in the report. */
function DayItem({ book, day }: { book: FinanceBook; day: DepartmentDay }) {
  const { date, income, expense, what, more } = day;
  const both = income > 0 && expense > 0;
  return (
    <li className="border-t border-dashed">
      <Link
        href={dayHref(book, date)}
        // As many as there are days: loading each one when a finger passes would use up
        // the free plan's time (ADR 0013).
        prefetch={false}
        className="block rounded-md py-2 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex items-baseline justify-between gap-3">
          <span>
            {WEEKDAY_NAMES[weekdayOf(date)]}, {dayMonth(date)}
          </span>
          {both ? (
            <ResultText net={income - expense} />
          ) : (
            <span className="whitespace-nowrap tabular-nums">
              <span className="text-muted-foreground">
                {income > 0 ? "Thu" : "Chi"}
              </span>{" "}
              <span className="font-semibold">
                {formatVND(income + expense)}
              </span>
            </span>
          )}
        </span>
        {both ? (
          <span className="mt-0.5 block text-xs text-muted-foreground tabular-nums">
            Thu {formatVND(income)} · Chi {formatVND(expense)}
          </span>
        ) : null}
        {what.length > 0 ? (
          <span className="mt-0.5 block text-xs text-pretty text-muted-foreground tabular-nums">
            {what.join(" · ")}
            {more > 0 ? ` · và ${more} mục khác` : null}
          </span>
        ) : null}
      </Link>
    </li>
  );
}
