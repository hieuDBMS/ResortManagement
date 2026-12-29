import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { NavLink } from "@/components/manager/nav-link";
import { dayMonth, WEEKDAY_NAMES, WEEKDAYS, weekdayOf } from "@/lib/calendar";
import { netOf, type DayTotal } from "@/lib/finance/day-book";
import { dayHref } from "@/lib/finance/range";
import { resultName, resultText } from "@/lib/finance/result";
import { formatCompactVND, formatShortMillions, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * The card that opens the console (FR-D11): what today brought in and cost, beside an
 * ordinary day, and the week behind it. Every day leads to its entries in the report.
 * In the morning, before anything is written down, it tells about yesterday.
 */
export function TodayCard({
  days,
  average,
  className,
}: {
  /** The last days, today at the end. */
  days: DayTotal[];
  average: { income: number; expense: number };
  className?: string;
}) {
  const today = days[days.length - 1];
  const yesterday = days[days.length - 2];
  const waiting = today.count === 0 && yesterday.count > 0;
  const shown = waiting ? yesterday : today;
  const net = netOf(shown);
  return (
    <section
      data-surface="feature"
      aria-label={waiting ? "Thu chi hôm qua" : "Thu chi hôm nay"}
      className={cn(
        "flex flex-col justify-between gap-4 panel p-4 sm:p-5",
        className,
      )}
    >
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-semibold">
            {waiting ? "Hôm qua" : "Hôm nay"}
            {waiting ? (
              <span className="ml-2 text-xs font-normal text-muted-foreground tiny:hidden">
                Hôm nay chưa ghi khoản nào
              </span>
            ) : null}
          </h2>
          <NavLink
            href={dayHref(shown.date)}
            className="-my-2 -mr-2 flex items-center gap-0.5 rounded-lg px-2 py-2 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:-my-3 pointer-coarse:py-3"
          >
            {shown.count > 0 ? `${shown.count} khoản` : "Mở ngày"}
            <ChevronRight aria-hidden className="size-4" />
          </NavLink>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          <Amount
            name="Thu"
            color="var(--chart-1)"
            value={shown.income}
            note={`Thường ngày ${formatCompactVND(Math.round(average.income))}`}
          />
          <Amount
            name="Chi"
            color="var(--chart-2)"
            value={shown.expense}
            note={`Thường ngày ${formatCompactVND(Math.round(average.expense))}`}
          />
          <Amount
            name={resultName(net)}
            value={Math.abs(net)}
            last
            className="max-sm:col-span-2 max-sm:flex max-sm:items-baseline max-sm:justify-between max-sm:border-t max-sm:pt-3"
          />
        </dl>
      </div>
      <Week days={days} shown={shown.date} />
    </section>
  );
}

function Amount({
  name,
  value,
  note,
  color,
  last = false,
  className,
}: {
  name: string;
  value: number;
  note?: string;
  color?: string;
  /** Beside its name on a phone, in one line under the others. */
  last?: boolean;
  className?: string;
}) {
  const text = formatVND(value);
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="flex items-center gap-1.5 text-sm text-muted-foreground">
        {color ? (
          <span
            aria-hidden
            className="size-2.5 shrink-0 rounded-sm"
            style={{ background: color }}
          />
        ) : null}
        {name}
      </dt>
      {/* As large as its place allows, so billions fit a third of the card. */}
      <dd
        className="@container font-semibold tracking-tight max-sm:min-w-0 max-sm:flex-1"
        style={
          { "--fit": `${(170 / text.length).toFixed(1)}cqw` } as CSSProperties
        }
      >
        <span
          className={cn(
            "block text-[clamp(0.875rem,var(--fit),1.75rem)] leading-9 whitespace-nowrap tabular-nums",
            last && "max-sm:text-right max-sm:text-xl max-sm:leading-7",
          )}
        >
          {text}
        </span>
      </dd>
      {note ? <dd className="text-xs text-muted-foreground">{note}</dd> : null}
    </div>
  );
}

/** Seven small pairs of columns; each is a link to its day. */
function Week({ days, shown }: { days: DayTotal[]; shown: string }) {
  const largest = Math.max(1, ...days.flatMap((d) => [d.income, d.expense]));
  const height = (value: number) =>
    value === 0 ? "1px" : `max(3px, ${(value / largest) * 100}%)`;
  return (
    <ul
      aria-label={`${days.length} ngày gần nhất`}
      className="-mx-1.5 grid grid-cols-7"
    >
      {days.map((day, index) => {
        const isToday = index === days.length - 1;
        const net = netOf(day);
        const name = `${WEEKDAY_NAMES[weekdayOf(day.date)]}, ${dayMonth(day.date)}`;
        return (
          <li key={day.date} className="group/day relative">
            <Link
              href={dayHref(day.date)}
              // Seven addresses: loading each one when the pointer passes would
              // use up the free plan's time (ADR 0013).
              prefetch={false}
              aria-label={`${isToday ? "Hôm nay" : name}: thu ${formatVND(day.income)}, chi ${formatVND(day.expense)}, ${resultText(net).toLowerCase()}`}
              className={cn(
                "flex flex-col items-center rounded-lg px-0.5 pt-2 pb-1.5 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
                day.date === shown && "bg-muted",
              )}
            >
              <span
                aria-hidden
                className="flex h-16 w-full items-end justify-center gap-0.5 short:h-10"
              >
                <Bar height={height(day.income)} color="var(--chart-1)" />
                <Bar height={height(day.expense)} color="var(--chart-2)" />
              </span>
              <span
                className={cn(
                  "mt-1.5 text-xs",
                  day.date === shown
                    ? "font-semibold"
                    : "text-muted-foreground",
                )}
              >
                {isToday ? "Nay" : WEEKDAYS[weekdayOf(day.date)]}
              </span>
              <span className="text-[0.6875rem] text-muted-foreground tabular-nums">
                {net > 0 ? "+" : ""}
                {formatShortMillions(net)}
              </span>
            </Link>
            <DayTip
              // Inside the card at both ends.
              className={
                index < 2
                  ? "left-0"
                  : index > days.length - 3
                    ? "right-0"
                    : "left-1/2 -translate-x-1/2"
              }
            >
              <span className="block font-semibold">{name}</span>
              <TipLine
                name="Thu"
                color="var(--chart-1)"
                value={formatVND(day.income)}
              />
              <TipLine
                name="Chi"
                color="var(--chart-2)"
                value={formatVND(day.expense)}
              />
              <TipLine
                name={resultName(net)}
                value={formatVND(Math.abs(net))}
              />
            </DayTip>
          </li>
        );
      })}
    </ul>
  );
}

const Bar = ({ height, color }: { height: string; color: string }) => (
  <span
    className="w-full max-w-3 rounded-t-[3px]"
    style={{ height, background: color }}
  />
);

/** Exact figures under the pointer; a finger opens the day instead. */
const DayTip = ({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) => (
  <span
    aria-hidden
    className={cn(
      "pointer-events-none absolute bottom-full z-10 mb-1 hidden w-44 rounded-lg bg-popover p-2.5 text-xs text-popover-foreground shadow-float group-focus-within/day:block group-hover/day:block pointer-coarse:!hidden",
      className,
    )}
  >
    {children}
  </span>
);

const TipLine = ({
  name,
  color,
  value,
}: {
  name: string;
  color?: string;
  value: string;
}) => (
  <span className="mt-1 flex items-center justify-between gap-3">
    <span className="flex items-center gap-1.5">
      {color ? (
        <span className="size-2 rounded-sm" style={{ background: color }} />
      ) : null}
      {name}
    </span>
    <span className="tabular-nums">{value}</span>
  </span>
);
