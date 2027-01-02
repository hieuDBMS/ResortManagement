import { ChevronRight } from "lucide-react";
import { prefetch } from "next/cache";

import { CardLink } from "@/components/dashboard/card-link";
import {
  Parts,
  ShareItem,
  ShareItems,
  ShareRow,
} from "@/components/dashboard/share-row";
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
import { monthPeriod } from "@/lib/finance/period";
import { readRange, type MonthSearchParams } from "@/lib/finance/read-period";
import { formatVND } from "@/lib/format";
import { can } from "@/lib/permissions";

/**
 * The pay of the month (FR-D13): the total, the attendance behind it and every department,
 * which opens to its people. Of a period that is over it is the last month. For managers and
 * the director (FR-H10).
 */
export async function PayrollCard({
  searchParams,
  className,
}: {
  searchParams: MonthSearchParams;
  className?: string;
}) {
  await prefetch();
  const [user, { range, today }] = await Promise.all([
    getCurrentUser(),
    readRange(searchParams),
  ]);
  if (!can(user.role, "readPeople")) return null;
  const month = monthPeriod((range.to < today ? range.to : today).slice(0, 7));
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
  const months = monthsToShow(now.data, before.data, today <= month.to);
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

function Departments({ pay }: { pay: PayGlance }) {
  return (
    <ul
      aria-label="Lương theo bộ phận"
      className="divide-y divide-border/60 border-border/60 max-xl:border-t xl:col-span-2 xl:-mt-1"
    >
      {pay.departments.map(({ id, name, total, share, detail, people }) => (
        <ShareRow
          key={id}
          name={name}
          amount={total}
          share={share}
          detail={detail}
        >
          <ShareItems>
            {people.map((person) => (
              <ShareItem
                key={person.id}
                title={person.name}
                amount={person.pay}
              >
                <Parts of={person.detail} className="mt-0.5" />
              </ShareItem>
            ))}
          </ShareItems>
        </ShareRow>
      ))}
    </ul>
  );
}

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
