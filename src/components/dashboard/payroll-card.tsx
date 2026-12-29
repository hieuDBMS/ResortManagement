import { ChevronDown, ChevronRight } from "lucide-react";
import { prefetch } from "next/cache";
import { Fragment } from "react";

import { CardLink } from "@/components/dashboard/card-link";
import { NavLink } from "@/components/manager/nav-link";
import { RetryButton } from "@/components/manager/retry-button";
import { StatusBadge } from "@/components/manager/status-badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getSheet } from "@/lib/attendance/data";
import {
  monthsToShow,
  payGlance,
  type PayGlance,
} from "@/lib/attendance/pay-glance";
import { getCurrentUser } from "@/lib/auth";
import { getToday } from "@/lib/finance/data";
import { monthPeriod } from "@/lib/finance/period";
import { formatPercent, formatVND } from "@/lib/format";
import { can } from "@/lib/permissions";
import { cn } from "@/lib/utils";

/**
 * The pay of the month (FR-D13): the total, the attendance behind it and every department,
 * which opens to its people. For managers and the director (FR-H10).
 */
export async function PayrollCard({ className }: { className?: string }) {
  await prefetch();
  const [user, today] = await Promise.all([getCurrentUser(), getToday()]);
  if (!can(user.role, "readPeople")) return null;
  const month = monthPeriod(today.slice(0, 7));
  const [now, before] = await Promise.all([
    getSheet(month.key, today),
    getSheet(month.prev, today),
  ]);
  if (now.error !== null) {
    return (
      <Card className={className}>
        <CardHeader>
          <CardTitle>Lương {month.label.toLowerCase()}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">{now.error}</p>
          <RetryButton />
        </CardContent>
      </Card>
    );
  }
  const months = monthsToShow(now.data, before.data);
  return (
    <PayrollSummary
      className={className}
      name={month.label.toLowerCase()}
      pay={months && payGlance(months.shown)}
      earlier={months?.earlier ? payGlance(months.earlier) : null}
    />
  );
}

export function PayrollSummary({
  name,
  pay,
  earlier,
  className,
}: {
  /** "tháng 12/2026", for a month without anything to tell. */
  name: string;
  pay: PayGlance | null;
  /** The month before, to compare with. */
  earlier: PayGlance | null;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Lương {pay?.name ?? name}</CardTitle>
        <CardDescription>
          Tính từ chấm công, không tự ghi vào khoản chi.
        </CardDescription>
        <CardAction>
          <CardLink href={pay?.href ?? "/attendance/payroll"}>
            Bảng lương
          </CardLink>
        </CardAction>
      </CardHeader>
      <CardContent>
        {pay ? (
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-3 xl:gap-8">
            <Total pay={pay} earlier={earlier} />
            <Departments pay={pay} />
          </div>
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Chưa chấm công ngày nào nên chưa có lương để tính.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function Total({
  pay,
  earlier,
}: {
  pay: PayGlance;
  earlier: PayGlance | null;
}) {
  return (
    <div className="grid grid-cols-1 content-start gap-4 md:grid-cols-2 md:gap-8 xl:grid-cols-1 xl:gap-5">
      <div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-3xl font-semibold tracking-tight tabular-nums">
            {pay.total === null ? "Chưa tính được" : formatVND(pay.total)}
          </span>
          <StatusBadge {...pay.status} />
        </p>
        <Parts of={pay.detail} />
        {earlier && earlier.total !== null ? (
          <NavLink
            href={earlier.href}
            className="mt-2 -ml-1.5 inline-flex items-center gap-1 rounded-md px-1.5 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
          >
            <span className="text-muted-foreground">
              {sentence(earlier.name)}
            </span>
            <span className="font-medium tabular-nums">
              {formatVND(earlier.total)}
            </span>
            <ChevronRight
              aria-hidden
              className="size-4 text-muted-foreground"
            />
          </NavLink>
        ) : null}
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        {pay.facts.map(({ label, value, note }) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-semibold tabular-nums">{value}</dd>
            <dd className="text-xs text-muted-foreground tabular-nums">
              {note}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Each department opens to its people without any script, as in "Cần xử lý". */
function Departments({ pay }: { pay: PayGlance }) {
  return (
    <ul
      aria-label="Lương theo bộ phận"
      className="divide-y divide-border/60 border-border/60 max-xl:border-t xl:col-span-2 xl:-mt-1"
    >
      {pay.departments.map(({ id, name, total, share, detail, people }) => (
        <li key={id} className="py-1">
          <details className="group/line">
            <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg px-2 py-2 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="truncate font-medium">{name}</span>
                  <Pay amount={total} />
                </span>
                <span className="mt-1.5 flex items-center gap-3">
                  <span
                    aria-hidden
                    className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
                  >
                    <span
                      className="block h-full rounded-full bg-chart-2"
                      style={{ width: `${share * 100}%` }}
                    />
                  </span>
                  <span className="w-11 text-right text-xs text-muted-foreground tabular-nums">
                    {formatPercent(share)}
                  </span>
                </span>
                <Parts of={detail} />
              </span>
              <ChevronDown
                aria-hidden
                className="size-4 shrink-0 text-muted-foreground transition-transform group-open/line:rotate-180 motion-reduce:transition-none"
              />
            </summary>
            <ul className="mx-2 mt-1 mb-2 grid grid-cols-1 gap-x-8 md:grid-cols-2">
              {people.map((person) => (
                <li
                  key={person.id}
                  className="flex items-baseline justify-between gap-3 border-t border-dashed py-2 text-sm"
                >
                  <span className="min-w-0">
                    <span className="block">{person.name}</span>
                    <Parts of={person.detail} className="mt-0.5" />
                  </span>
                  <Pay amount={person.pay} />
                </li>
              ))}
            </ul>
          </details>
        </li>
      ))}
    </ul>
  );
}

/** Short parts in one line; it breaks between two of them, never inside one. */
const Parts = ({ of, className }: { of: string[]; className?: string }) => (
  <span
    className={cn(
      "mt-1 block text-xs text-muted-foreground tabular-nums",
      className,
    )}
  >
    {of.map((part, i) => (
      <Fragment key={part}>
        <span className="whitespace-nowrap">
          {part}
          {i < of.length - 1 ? " ·" : ""}
        </span>{" "}
      </Fragment>
    ))}
  </span>
);

const Pay = ({ amount }: { amount: number | null }) => (
  <span
    className={cn(
      "shrink-0 whitespace-nowrap tabular-nums",
      amount === null ? "text-muted-foreground" : "font-semibold",
    )}
  >
    {amount === null ? "Chưa tính" : formatVND(amount)}
  </span>
);

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
