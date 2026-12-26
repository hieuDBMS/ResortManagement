"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { WEEKDAY_NAMES, WEEKDAYS, weekdayOf } from "@/lib/calendar";
import { monthPeriod } from "@/lib/finance/period";
import {
  addDays,
  mondayOf,
  rangeAt,
  type ReportRange,
} from "@/lib/finance/range";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Always as many, so that the buttons below stay where they are. */
const WEEKS = 6;
const SHORTCUTS = {
  day: [
    ["Hôm nay", 0],
    ["Hôm qua", -1],
  ],
  week: [
    ["Tuần này", 0],
    ["Tuần trước", -7],
  ],
} as const;

/** A calendar of one month: one tap picks a day, or the week it is in. */
export function DayGrid({
  kind,
  value,
  today,
  onPick,
}: {
  kind: "day" | "week";
  value: ReportRange;
  today: string;
  onPick: (range: ReportRange) => void;
}) {
  const [key, setKey] = useState(
    // A week over the end of a month opens at the month of today, if it has it.
    (today >= value.from && today <= value.to ? today : value.to).slice(0, 7),
  );
  const month = monthPeriod(key);
  const first = mondayOf(month.from);
  const weeks = Array.from({ length: WEEKS }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => addDays(first, week * 7 + day)),
  );

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        {SHORTCUTS[kind].map(([name, shift]) => {
          const range = rangeAt(kind, addDays(today, shift));
          return (
            <Button
              key={name}
              type="button"
              variant="outline"
              aria-pressed={range.query === value.query}
              className="aria-pressed:border-primary aria-pressed:bg-accent"
              onClick={() => onPick(range)}
            >
              {name}
            </Button>
          );
        })}
      </div>
      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Tháng trước"
          disabled={key <= "2000-01"}
          onClick={() => setKey(month.prev)}
        >
          <ChevronLeft aria-hidden />
        </Button>
        <span aria-live="polite" className="font-medium tabular-nums">
          {month.label}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Tháng sau"
          disabled={key >= "2099-12"}
          onClick={() => setKey(month.next)}
        >
          <ChevronRight aria-hidden />
        </Button>
      </div>
      <div className="text-sm tabular-nums">
        <div
          aria-hidden
          className="grid grid-cols-7 pb-1 text-center text-xs text-muted-foreground"
        >
          {[...WEEKDAYS.slice(1), WEEKDAYS[0]].map((name) => (
            <span key={name}>{name}</span>
          ))}
        </div>
        <div className="space-y-1">
          {weeks.map((days) =>
            kind === "week" ? (
              <WeekRow
                key={days[0]}
                days={days}
                month={key}
                today={today}
                picked={days[0] === value.from}
                onPick={onPick}
              />
            ) : (
              <div key={days[0]} className="grid grid-cols-7 gap-1">
                {days.map((date) => (
                  <button
                    key={date}
                    type="button"
                    aria-label={`${WEEKDAY_NAMES[weekdayOf(date)]}, ${formatDate(date)}`}
                    aria-pressed={date === value.from}
                    onClick={() => onPick(rangeAt("day", date))}
                    className={cn(
                      "h-9 rounded-lg border border-transparent font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-10",
                      toneOf(date, key, today),
                      date === value.from &&
                        "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
                    )}
                  >
                    {Number(date.slice(8))}
                  </button>
                ))}
              </div>
            ),
          )}
        </div>
      </div>
    </div>
  );
}

/** Days still to come and those of other months step back; today has a frame. */
const toneOf = (date: string, month: string, today: string) =>
  cn(
    (date > today || date.slice(0, 7) !== month) && "text-muted-foreground",
    date.slice(0, 7) !== month && "font-normal",
    date === today && "border-foreground",
  );

function WeekRow({
  days,
  month,
  today,
  picked,
  onPick,
}: {
  days: string[];
  month: string;
  today: string;
  picked: boolean;
  onPick: (range: ReportRange) => void;
}) {
  const range = rangeAt("week", days[0]);
  return (
    <button
      type="button"
      aria-label={range.label}
      aria-pressed={picked}
      onClick={() => onPick(range)}
      className={cn(
        "grid h-9 w-full grid-cols-7 items-center rounded-lg border font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-10",
        picked &&
          "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
      )}
    >
      {days.map((date) => (
        <span
          key={date}
          className={cn(
            "mx-auto grid size-7 place-items-center rounded-md border border-transparent",
            picked
              ? date === today && "border-primary-foreground"
              : toneOf(date, month, today),
          )}
        >
          {Number(date.slice(8))}
        </span>
      ))}
    </button>
  );
}
