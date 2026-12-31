import {
  Bird,
  Building2,
  ChevronDown,
  Egg,
  Shapes,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { AreaDays } from "@/components/dashboard/area-days";
import { MoneyLists } from "@/components/dashboard/money-lists";
import { ResultText } from "@/components/finance/result";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { BoardPeriod } from "@/lib/finance/board";
import { BOOKS, type FinanceBook } from "@/lib/finance/books";
import type { DepartmentResult } from "@/lib/finance/department-book";
import { NO_DEPARTMENT } from "@/lib/finance/result";
import { formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Departments are rows of the database: one without a picture of its own gets a house. */
const ICONS: Record<string, LucideIcon> = {
  "Nuôi gà": Egg,
  "Nuôi vịt": Bird,
  [NO_DEPARTMENT]: Shapes,
};

/** One line of a table where the card is wide enough; two lines for each on a phone. */
const LINE =
  "@xl:grid @xl:grid-cols-[minmax(0,1fr)_6.5rem_6.5rem_11.5rem_1rem] @xl:items-center @xl:gap-x-2 @2xl:grid-cols-[minmax(0,1fr)_7.25rem_7.25rem_12.25rem_1rem] @2xl:gap-x-4";
/** Room between the expenses and the words of the result. */
const LAST = "@xl:pl-3 @2xl:pl-5";

/**
 * What is behind the figures of the chosen area (FR-D14 – FR-D16). The resort: where its money
 * came from and what it went to. The poultry: the chickens and the ducks with a profit or loss
 * each. Every line opens to its days and what was bought, and leads to its records in the lists.
 * An area that is not divided shows its days at once.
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
  const { divided } = BOOKS[book];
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
        ) : divided === null ? (
          <AreaDays
            book={book}
            part={departments[0]}
            month={month}
            first={ALONE_DAYS}
          />
        ) : divided === "items" ? (
          <MoneyLists
            book={book}
            parts={departments}
            month={month}
            income={income}
            expense={expense}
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

const Net = (props: { net: number }) => (
  <ResultText
    {...props}
    className={cn("ml-auto @xl:w-full @xl:[&>:last-child]:ml-auto", LAST)}
  />
);

/** Days that an opened department starts with. */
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
  const { name, income, expense, net } = department;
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
              <Net net={net} />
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
            <Net net={net} />
          </span>
          <ChevronDown
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground transition-transform group-open/line:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <div className="mx-2 mt-1 mb-3">
          <AreaDays
            book={book}
            part={department}
            month={month}
            first={FIRST_DAYS}
          />
        </div>
      </details>
    </li>
  );
}

const amountOf = (amount: number) => (amount > 0 ? formatVND(amount) : "–");
