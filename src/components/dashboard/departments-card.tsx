import {
  BedDouble,
  Bird,
  BriefcaseBusiness,
  Building2,
  ChevronDown,
  ChevronRight,
  ConciergeBell,
  Egg,
  Flower2,
  Megaphone,
  Shapes,
  UtensilsCrossed,
  Wine,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { ResultText } from "@/components/finance/result";
import { NavLink } from "@/components/manager/nav-link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { dayMonth, WEEKDAY_NAMES, weekdayOf } from "@/lib/calendar";
import type { BoardPeriod } from "@/lib/finance/board";
import { BOOKS, expensesPath, type FinanceBook } from "@/lib/finance/books";
import type {
  DepartmentDay,
  DepartmentResult,
} from "@/lib/finance/department-book";
import { dayHref } from "@/lib/finance/range";
import { NO_DEPARTMENT } from "@/lib/finance/result";
import { formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Departments are rows of the database: one without a picture of its own gets a house. */
const ICONS: Record<string, LucideIcon> = {
  "Buồng phòng": BedDouble,
  "Nhà hàng": UtensilsCrossed,
  "Quầy bar": Wine,
  Spa: Flower2,
  "Nuôi gà": Egg,
  "Nuôi vịt": Bird,
  "Kỹ thuật": Wrench,
  "Lễ tân": ConciergeBell,
  "Hành chính": BriefcaseBusiness,
  "Kinh doanh": Megaphone,
  [NO_DEPARTMENT]: Shapes,
};

/** One line of a table where the card is wide enough; two lines for each on a phone. */
const LINE =
  "@xl:grid @xl:grid-cols-[minmax(0,1fr)_6.5rem_6.5rem_11.5rem_1rem] @xl:items-center @xl:gap-x-2 @2xl:grid-cols-[minmax(0,1fr)_7.25rem_7.25rem_12.25rem_1rem] @2xl:gap-x-4";
/** Room between the expenses and the words of the result. */
const LAST = "@xl:pl-3 @2xl:pl-5";

/**
 * What is behind the figures of the chosen area (FR-D14 – FR-D16): every department with its
 * income, its expenses and what is left, which opens to its days and what was bought and leads
 * to its records in the lists. An area that is not divided shows its days at once.
 */
export function DepartmentsCard({
  book,
  period,
  departments,
  quiet,
  children,
  className,
}: {
  book: FinanceBook;
  period: BoardPeriod;
  departments: DepartmentResult[];
  /** Names of those without anything in the period. */
  quiet: string[];
  /** Under the list. */
  children?: ReactNode;
  className?: string;
}) {
  const { name, income, expense } = period;
  const divided = BOOKS[book].departments;
  const month = period.range.to.slice(0, 7);
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Chi tiết {BOOKS[book].name.toLowerCase()}</CardTitle>
        <CardDescription>
          {name}
          {departments.length === 0
            ? null
            : divided
              ? " · bấm để xem từng ngày"
              : ` · ${departments[0].days.length} ngày có thu, chi`}
        </CardDescription>
      </CardHeader>
      <CardContent className="@container space-y-3">
        {departments.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {name} chưa có khoản thu chi nào.
          </p>
        ) : !divided ? (
          <DepartmentDays
            book={book}
            department={departments[0]}
            month={month}
            first={ALONE_DAYS}
          />
        ) : (
          <div className="-mt-1">
            <div
              aria-hidden
              className={cn(
                "hidden border-b px-2 pb-2 text-right text-xs text-muted-foreground",
                LINE,
              )}
            >
              <span className="text-left">Bộ phận</span>
              <span>Thu</span>
              <span>Chi</span>
              <span>Lãi / lỗ</span>
            </div>
            <ul
              aria-label="Thu, chi, lãi lỗ từng bộ phận"
              className="divide-y divide-border/60"
            >
              {departments.map((department) => (
                <DepartmentRow
                  key={department.name}
                  book={book}
                  department={department}
                  month={month}
                />
              ))}
            </ul>
            <div
              className={cn(
                "hidden border-t px-2 pt-3 text-right text-sm font-semibold tabular-nums",
                LINE,
              )}
            >
              <span className="text-left">Tổng cộng</span>
              <span>{formatVND(income)}</span>
              <span>{formatVND(expense)}</span>
              <Net net={income - expense} />
            </div>
          </div>
        )}
        {quiet.length > 0 && departments.length > 0 ? (
          <p className="text-xs text-pretty text-muted-foreground">
            Chưa có thu chi: {quiet.join(", ")}.
          </p>
        ) : null}
        {children}
      </CardContent>
    </Card>
  );
}

const Net = (props: { net: number; shared?: boolean }) => (
  <ResultText
    {...props}
    className={cn("ml-auto @xl:w-full @xl:[&>:last-child]:ml-auto", LAST)}
  />
);

/** Days that an opened department starts with: a restaurant has some on every day. */
const FIRST_DAYS = 8;
/** The same where they are all there is to show. */
const ALONE_DAYS = 12;

function DepartmentRow({
  book,
  department,
  month,
}: {
  book: FinanceBook;
  department: DepartmentResult;
  month: string;
}) {
  const { name, income, expense, net, shared } = department;
  const Icon = ICONS[name] ?? Building2;
  return (
    <li className="py-0.5">
      {/* Opens without any script, so it works while the page is still loading. */}
      <details className="group/line">
        <summary
          className={cn(
            "flex cursor-pointer list-none items-center gap-2.5 rounded-lg py-2.5 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring @xl:px-2 @xl:py-1.5 pointer-coarse:@xl:py-2 [&::-webkit-details-marker]:hidden",
            LINE,
          )}
        >
          <span className="contents @xl:flex @xl:min-w-0 @xl:items-center @xl:gap-2 @2xl:gap-3">
            <span
              aria-hidden
              className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary tiny:hidden [&_svg]:size-4.5"
            >
              <Icon />
            </span>
            <span className="hidden truncate font-medium @xl:block">
              {name}
            </span>
          </span>
          {/* The same figures for a narrow card: a table does not fit a phone. */}
          <span className="min-w-0 flex-1 @xl:hidden">
            <span className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-medium">{name}</span>
              <Net net={net} shared={shared} />
            </span>
            <span className="mt-1 grid grid-cols-2 gap-x-3 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
              <span>Thu {amountOf(income)}</span>
              <span className="text-right">Chi {amountOf(expense)}</span>
            </span>
          </span>
          <span className="hidden text-right tabular-nums @xl:block">
            <span className="sr-only">Thu </span>
            {amountOf(income)}
          </span>
          <span className="hidden text-right tabular-nums @xl:block">
            <span className="sr-only">Chi </span>
            {amountOf(expense)}
          </span>
          <span className="hidden @xl:block">
            <Net net={net} shared={shared} />
          </span>
          <ChevronDown
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground transition-transform group-open/line:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <div className="mx-2 mt-1 mb-3">
          <DepartmentDays
            book={book}
            department={department}
            month={month}
            first={FIRST_DAYS}
          />
        </div>
      </details>
    </li>
  );
}

/** Links to the records of a department, and its days with what was bought. */
function DepartmentDays({
  book,
  department: { name, expense, shared, sources, days },
  month,
  first,
}: {
  book: FinanceBook;
  department: DepartmentResult;
  /** "2026-12": the lists show one month. */
  month: string;
  /** Days that it starts with. */
  first: number;
}) {
  const [all, setAll] = useState(false);
  return (
    <>
      <p className="mb-2 flex flex-wrap gap-2">
        {sources.map((source) => (
          <RecordsLink
            key={source}
            href={`${BOOKS[book].incomes.href}?month=${month}&source=${encodeURIComponent(source)}`}
          >
            Khoản thu {source}
          </RecordsLink>
        ))}
        {expense > 0 ? (
          <RecordsLink
            href={expensesPath(
              book,
              month,
              name === NO_DEPARTMENT ? undefined : name,
            )}
          >
            Khoản chi{BOOKS[book].departments ? ` ${name}` : null}
          </RecordsLink>
        ) : null}
      </p>
      <ul className="grid grid-cols-1 gap-x-8 @xl:grid-cols-2">
        {(all ? days : days.slice(0, first)).map((day) => (
          <DayItem key={day.date} book={book} day={day} shared={shared} />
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

const amountOf = (amount: number) => (amount > 0 ? formatVND(amount) : "–");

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
function DayItem({
  book,
  day,
  shared,
}: {
  book: FinanceBook;
  day: DepartmentDay;
  shared: boolean;
}) {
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
            <ResultText net={income - expense} shared={shared} />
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
