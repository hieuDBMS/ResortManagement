"use client";

import { useState } from "react";

import { useDayOpener } from "@/components/finance/report/day-book";
import { useReportAddress } from "@/components/finance/report/use-report-address";
import { NavLink } from "@/components/manager/nav-link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { dayMonth, WEEKDAY_NAMES, WEEKDAYS, weekdayOf } from "@/lib/calendar";
import {
  calendarMonths,
  HEAT_STEPS,
  heatOf,
  netOf,
  type CalendarMonth,
  type DayTotal,
} from "@/lib/finance/day-book";
import { formatCompactVND, formatMillions, formatVND } from "@/lib/format";
import { cn } from "@/lib/utils";

/** What the colour and the figure of a day stand for. */
type Measure = "net" | "income" | "expense";

const MEASURES: Array<{ id: Measure; name: string }> = [
  { id: "net", name: "Chênh lệch" },
  { id: "income", name: "Thu" },
  { id: "expense", name: "Chi" },
];

const valueOf = (day: DayTotal, measure: Measure) =>
  measure === "net" ? netOf(day) : day[measure];

/** Per cent of the colour in a step, on the card's own ground. */
const TINT = [0, 13, 27, 44, 64];

/** Blue for what came in, orange for what went out, the card itself for neither. */
function tint(heat: number): string | undefined {
  if (heat === 0) return undefined;
  const color = heat > 0 ? "var(--chart-1)" : "var(--chart-2)";
  return `color-mix(in oklab, ${color} ${TINT[Math.abs(heat)]}%, var(--card))`;
}

/** Below zero for expenses: they are orange wherever they stand. */
const heat = (day: DayTotal, measure: Measure, largest: number) =>
  heatOf(measure === "expense" ? -day.expense : valueOf(day, measure), largest);

/** Millions in few characters: "+12,3", "−103", "–" for nothing. */
function short(value: number, signed: boolean): string {
  const rounded =
    Math.abs(value) >= 100_000_000 ? Math.round(value / 1e6) * 1e6 : value;
  return `${signed && value > 0 ? "+" : ""}${formatMillions(rounded)}`;
}

const describe = (day: DayTotal) =>
  `${WEEKDAY_NAMES[weekdayOf(day.date)]} ${dayMonth(day.date)}: thu ${formatVND(day.income)}, chi ${formatVND(day.expense)}, chênh lệch ${formatVND(netOf(day))}`;

/**
 * The days of the period as a calendar, coloured by what they brought in or cost
 * (FR-D09). A tap opens the day. Longer periods show small months that lead to the
 * report of that month.
 */
export function DayCalendar({
  range,
  days,
  today,
  small,
  className,
}: {
  range: { from: string; to: string };
  days: DayTotal[];
  today: string;
  /** Months without figures, for a period too long to open its days here. */
  small: boolean;
  className?: string;
}) {
  const [measure, setMeasure] = useState<Measure>("net");
  const months = calendarMonths(range);
  const byDate = new Map(days.map((day) => [day.date, day]));
  const largest = Math.max(
    0,
    ...days.map((day) => Math.abs(valueOf(day, measure))),
  );
  const View = small ? SmallMonth : Month;
  return (
    <Card className={className}>
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle>Lịch thu chi</CardTitle>
          <CardDescription className="print:hidden">
            {small
              ? "Bấm vào một tháng để xem từng ngày."
              : "Triệu đồng. Bấm vào một ngày để xem từng khoản."}
          </CardDescription>
        </div>
        <Tabs
          value={measure}
          onValueChange={(next) => setMeasure(next as Measure)}
          className="max-sm:w-full print:hidden"
        >
          <TabsList className="max-sm:w-full" aria-label="Số liệu trên lịch">
            {MEASURES.map(({ id, name }) => (
              <TabsTrigger key={id} value={id}>
                {name}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </CardHeader>
      <CardContent className="space-y-4 max-sm:px-2.5">
        <div
          className={cn(
            "grid gap-x-6 gap-y-5",
            small
              ? "grid-cols-2 sm:grid-cols-3 xl:grid-cols-4"
              : months.length > 1 && "lg:grid-cols-2",
          )}
        >
          {months.map((month) => (
            <View
              key={month.key}
              month={month}
              byDate={byDate}
              measure={measure}
              largest={largest}
              today={today}
              named={months.length > 1}
            />
          ))}
        </div>
        <Legend measure={measure} />
      </CardContent>
    </Card>
  );
}

type MonthProps = {
  month: CalendarMonth;
  byDate: Map<string, DayTotal>;
  measure: Measure;
  largest: number;
  today: string;
  named: boolean;
};

/** Left or right edge of the card: the figures of a day open towards the middle. */
const TIP_SIDE = ["left-0", "left-0", "", "", "", "right-0", "right-0"];

function Month({ month, byDate, measure, largest, today, named }: MonthProps) {
  const opener = useDayOpener();
  const [active, setActive] = useState<string | null>(null);
  return (
    <div>
      {named ? (
        <p className="mb-2 text-sm font-semibold">{month.label}</p>
      ) : null}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {[1, 2, 3, 4, 5, 6, 0].map((weekday) => (
          <abbr
            key={weekday}
            title={WEEKDAY_NAMES[weekday]}
            className="pb-0.5 text-center text-xs text-muted-foreground no-underline"
          >
            {WEEKDAYS[weekday]}
          </abbr>
        ))}
        {month.weeks.flat().map((date, i) => {
          if (!date) return <span key={i} aria-hidden />;
          const day = byDate.get(date);
          const number = Number(date.slice(8));
          if (!day) {
            return (
              <span
                key={i}
                className="h-13 rounded-lg px-1.5 py-1 text-[11px] text-muted-foreground/60 sm:h-16 sm:px-2 sm:py-1.5 sm:text-xs"
              >
                {number}
              </span>
            );
          }
          const value = valueOf(day, measure);
          return (
            <button
              key={i}
              type="button"
              aria-label={describe(day)}
              aria-current={date === today ? "date" : undefined}
              onClick={() => opener?.open(date)}
              onMouseEnter={() => setActive(date)}
              onMouseLeave={() => setActive(null)}
              className="relative flex h-13 min-w-0 flex-col items-start justify-between rounded-lg border border-border/60 px-1.5 py-1 text-left transition-shadow outline-none hover:shadow-float focus-visible:ring-2 focus-visible:ring-ring aria-[current=date]:border-2 aria-[current=date]:border-foreground sm:h-16 sm:px-2 sm:py-1.5 tiny:px-1"
              style={{ background: tint(heat(day, measure, largest)) }}
            >
              <span className="text-[11px] leading-none sm:text-xs">
                {number}
              </span>
              <span className="w-full text-right text-[11px] leading-none font-semibold tracking-tight whitespace-nowrap tabular-nums sm:text-sm tiny:text-[10px]">
                {day.count > 0 ? short(value, measure === "net") : ""}
              </span>
              {active === date ? (
                <Tip day={day} className={TIP_SIDE[i % 7]} />
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The figures of the day under the mouse; a finger opens the day instead. */
function Tip({ day, className }: { day: DayTotal; className: string }) {
  const rows = [
    ["Thu", day.income, "var(--chart-1)"],
    ["Chi", day.expense, "var(--chart-2)"],
    ["Chênh lệch", netOf(day), null],
  ] as const;
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute bottom-[calc(100%+6px)] z-10 hidden w-52 rounded-lg border bg-popover p-2.5 text-xs text-popover-foreground shadow-float sm:block pointer-coarse:hidden",
        className || "left-1/2 -translate-x-1/2",
      )}
    >
      <span className="mb-1.5 block font-semibold">
        {WEEKDAY_NAMES[weekdayOf(day.date)]}, {dayMonth(day.date)}
      </span>
      {rows.map(([name, amount, color]) => (
        <span key={name} className="flex justify-between gap-3">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            {color ? (
              <span
                className="size-2 rounded-sm"
                style={{ background: color }}
              />
            ) : null}
            {name}
          </span>
          <span className="tabular-nums">{formatVND(amount)}</span>
        </span>
      ))}
    </span>
  );
}

function SmallMonth({ month, byDate, measure, largest, today }: MonthProps) {
  const { href } = useReportAddress(today);
  const days = month.weeks
    .flat()
    .flatMap((date) => (date && byDate.get(date)) || []);
  const total = days.reduce((sum, day) => sum + valueOf(day, measure), 0);
  const cells = (
    <>
      <span className="block text-sm font-semibold">{month.label}</span>
      <span className="mb-2 block text-xs text-muted-foreground tabular-nums">
        {days.length > 0 ? formatCompactVND(total) : "Chưa có số liệu"}
      </span>
      <span aria-hidden className="grid grid-cols-7 gap-[3px]">
        {month.weeks.flat().map((date, i) => {
          const day = date ? byDate.get(date) : undefined;
          return (
            <span
              key={i}
              className={cn(
                "aspect-square rounded-[4px]",
                date && "bg-muted",
                day && "border border-border/60 bg-card",
              )}
              style={day && { background: tint(heat(day, measure, largest)) }}
            />
          );
        })}
      </span>
    </>
  );
  if (days.length === 0) return <div className="p-2">{cells}</div>;
  return (
    <NavLink
      href={href(`month=${month.key}`)}
      scroll={false}
      className="block rounded-xl p-2 transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
    >
      {cells}
    </NavLink>
  );
}

function Legend({ measure }: { measure: Measure }) {
  const steps = Array.from({ length: HEAT_STEPS + 1 }, (_, i) => i);
  const heats =
    measure === "net"
      ? [
          ...steps
            .slice(1)
            .reverse()
            .map((step) => -step),
          ...steps,
        ]
      : steps.map((step) => (measure === "expense" ? -step : step));
  const [low, high] =
    measure === "net" ? ["Chi nhiều hơn", "Thu nhiều hơn"] : ["Ít", "Nhiều"];
  return (
    <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground sm:justify-end">
      {low}
      <span aria-hidden className="flex gap-0.5">
        {heats.map((step) => (
          <span
            key={step}
            className="size-3.5 rounded-[4px] border border-border/60"
            style={{ background: tint(step) }}
          />
        ))}
      </span>
      {high}
    </p>
  );
}
