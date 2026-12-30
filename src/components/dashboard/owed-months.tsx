import { ChevronRight } from "lucide-react";

import { SettleButton } from "@/components/dashboard/settle-button";
import { NavLink } from "@/components/manager/nav-link";
import { expensesPath } from "@/lib/finance/books";
import type { OwedMonth } from "@/lib/finance/boss";
import { monthPeriod } from "@/lib/finance/period";
import { formatVND } from "@/lib/format";

/**
 * What the boss has to pay back (FR-F30): one box a month, with every department in it. A
 * department opens its expenses, those of the ponds in the book of the fish (FR-F29).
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
      {months.map(({ month, total, count, departments }) => {
        const label = monthPeriod(month).label.toLowerCase();
        return (
          <section
            key={month}
            aria-label={`Chờ sếp trả ${label}`}
            className="rounded-xl border bg-muted/40 p-3 text-sm"
          >
            <h3 className="text-xs text-muted-foreground">
              {monthPeriod(month).label} · {count} khoản
            </h3>
            <p className="text-lg font-semibold whitespace-nowrap tabular-nums">
              {formatVND(total)}
            </p>
            <ul className="mt-2 border-t pt-1">
              {departments.map(({ name, total, book = "resort" }) => (
                <li key={name}>
                  <NavLink
                    href={expensesPath(book, month, name)}
                    className="-mx-1.5 flex min-h-8 items-center gap-1.5 rounded-lg px-1.5 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
                  >
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">
                      {name}
                    </span>
                    <span className="font-medium whitespace-nowrap tabular-nums">
                      {formatVND(total)}
                    </span>
                    <ChevronRight
                      aria-hidden
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                  </NavLink>
                </li>
              ))}
            </ul>
            {canSettle ? (
              <div className="mt-3">
                <SettleButton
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
