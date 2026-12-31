import { ChevronRight } from "lucide-react";

import { SettleButton } from "@/components/dashboard/settle-button";
import { NavLink } from "@/components/manager/nav-link";
import { BOOKS, expensesPath } from "@/lib/finance/books";
import type { OwedMonth } from "@/lib/finance/boss";
import { monthPeriod } from "@/lib/finance/period";
import { formatVND } from "@/lib/format";

/**
 * What the boss has to pay back (FR-F30): one box for each area and month, as each is paid
 * by itself (FR-F29). It opens the expenses, of one department where the area has several.
 */
export function OwedMonths({
  months,
  thisMonth,
  canSettle,
}: {
  months: OwedMonth[];
  /** "2026-12" */
  thisMonth: string;
  canSettle: boolean;
}) {
  return (
    <div className="mx-2 mb-2 space-y-2">
      {months.map(({ book, month, total, count, departments }) => {
        const { label } = monthPeriod(month);
        const { name } = BOOKS[book];
        const parts = BOOKS[book].departments
          ? departments
          : [{ name: `Xem ${count} khoản chi`, total: null }];
        return (
          <section
            key={`${month} ${book}`}
            aria-label={`Chờ sếp trả ${name}, ${label.toLowerCase()}`}
            className="rounded-xl border bg-muted/40 p-3 text-sm"
          >
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="min-w-0">
                <span className="block font-medium">{name}</span>
                <span className="block text-xs text-muted-foreground">
                  {label} · {count} khoản
                </span>
              </h3>
              <p className="text-base font-semibold whitespace-nowrap tabular-nums">
                {formatVND(total)}
              </p>
            </div>
            <ul className="mt-2 border-t pt-1">
              {parts.map(({ name, total }) => (
                <li key={name}>
                  <NavLink
                    href={expensesPath(book, month, { department: name })}
                    className="-mx-1.5 flex min-h-8 items-center gap-1.5 rounded-lg px-1.5 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
                  >
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">
                      {name}
                    </span>
                    {total === null ? null : (
                      <span className="font-medium whitespace-nowrap tabular-nums">
                        {formatVND(total)}
                      </span>
                    )}
                    <ChevronRight
                      aria-hidden
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                  </NavLink>
                </li>
              ))}
            </ul>
            {canSettle ? (
              <div className="mt-2">
                <SettleButton
                  book={book}
                  month={month}
                  total={total}
                  count={count}
                  running={month === thisMonth}
                />
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
