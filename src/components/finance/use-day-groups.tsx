"use client";

import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { useState, type ReactNode } from "react";

import type { RowGroup } from "@/components/manager/data-table";
import { useRowLimit } from "@/components/manager/use-row-limit";
import { Button } from "@/components/ui/button";
import { dayMonth, dayName } from "@/lib/calendar";
import { cutDays, groupByDay } from "@/lib/finance/day-groups";
import { cn } from "@/lib/utils";

/** The latest days are the ones people look for: they start unfolded. */
const OPEN_AT_FIRST = 2;

/**
 * Puts the rows of a list under one heading per day, with the total of the day
 * (FR-F23). The totals count every row of a day, the ones not drawn too. While a
 * search is on, every day with a match is open.
 */
export function useDayGroups<T>({
  rows,
  dateOf,
  today,
  searching,
  amountOf,
  valueOf,
  barClassName,
}: {
  rows: T[];
  dateOf: (row: T) => string;
  today: string;
  searching: boolean;
  /** What a row adds to the bar of its day. */
  amountOf: (row: T) => number;
  /** The total at the right of a day's heading. */
  valueOf: (rows: T[]) => ReactNode;
  /** Colour of the bar that sets the days against each other. */
  barClassName: string;
}) {
  const days = groupByDay(rows, dateOf);
  /** Days folded or unfolded by hand. */
  const [byHand, setByHand] = useState<ReadonlyMap<string, boolean>>(new Map());
  const latest = new Set(days.slice(0, OPEN_AT_FIRST).map((day) => day.date));
  const isOpen = (date: string) =>
    searching || (byHand.get(date) ?? latest.has(date));

  const { limit, more, grow } = useRowLimit(
    days.filter((day) => isOpen(day.date)).flatMap((day) => day.rows),
  );
  const drawn = cutDays(days, isOpen, limit);
  const amounts = new Map(
    days.map((day) => [
      day.date,
      day.rows.reduce((sum, row) => sum + amountOf(row), 0),
    ]),
  );
  const highest = Math.max(1, ...amounts.values());

  function toggle(date: string, count: number) {
    const open = isOpen(date);
    setByHand(new Map(byHand).set(date, !open));
    // Room for its rows, or another open day would lose some of its own.
    if (!open) grow(count);
  }

  const groups = drawn.map(({ date, rows: all, open, shown }): RowGroup<T> => ({
    key: date,
    rows: shown,
    label: (
      <DayLabel
        date={date}
        today={today}
        count={all.length}
        share={(amounts.get(date) ?? 0) / highest}
        barClassName={barClassName}
      />
    ),
    value: valueOf(all),
    ...(searching ? {} : { open, onToggle: () => toggle(date, all.length) }),
  }));

  const allOpen = days.every((day) => isOpen(day.date));
  const Icon = allOpen ? ChevronsDownUp : ChevronsUpDown;
  return {
    groups,
    /** The rows on screen: only these may be ticked and deleted. */
    visible: drawn.flatMap((day) => day.shown),
    more,
    foldAll:
      searching || days.length < 2 ? null : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="max-sm:-mr-2.5"
          onClick={() =>
            setByHand(new Map(days.map((day) => [day.date, !allOpen])))
          }
        >
          <Icon aria-hidden />
          {allOpen ? "Thu gọn các ngày" : "Mở mọi ngày"}
        </Button>
      ),
    dayCount: days.length,
  };
}

function DayLabel({
  date,
  today,
  count,
  share,
  barClassName,
}: {
  date: string;
  today: string;
  count: number;
  share: number;
  barClassName: string;
}) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-x-3 max-md:flex-wrap">
      <span className="font-semibold whitespace-nowrap md:min-w-36">
        {dayName(date, today)}, {dayMonth(date)}
      </span>
      <span className="text-xs whitespace-nowrap text-muted-foreground max-md:basis-full md:min-w-16">
        {count} khoản
      </span>
      {/* How the day compares with the biggest one; the total beside it says it in figures. */}
      <span
        aria-hidden
        className="h-1.5 flex-1 max-md:hidden"
        title="So với ngày cao nhất"
      >
        <span
          className={cn("block h-full rounded-r-full", barClassName)}
          style={{ width: `${share * 100}%` }}
        />
      </span>
    </span>
  );
}
