import { SettleButton } from "@/components/dashboard/settle-button";
import type { OwedMonth } from "@/lib/finance/boss";
import { monthPeriod } from "@/lib/finance/period";
import { formatVND } from "@/lib/format";

/** What the boss has to pay back (FR-F30): one box a month, with every department in it. */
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
            <dl className="mt-2 space-y-1.5 border-t pt-2">
              {departments.map(({ name, total }) => (
                <div
                  key={name}
                  className="flex items-baseline justify-between gap-3"
                >
                  <dt className="truncate text-muted-foreground">{name}</dt>
                  <dd className="font-medium whitespace-nowrap tabular-nums">
                    {formatVND(total)}
                  </dd>
                </div>
              ))}
            </dl>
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
