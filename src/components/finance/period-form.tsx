"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import { Checked } from "@/components/checked";
import {
  CURRENT_PERIOD,
  KindTabs,
} from "@/components/finance/report/kind-tabs";
import { PeriodGrid } from "@/components/finance/report/period-grid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  addDays,
  customRange,
  isRunning,
  rangeAt,
  type ReportRange,
} from "@/lib/finance/range";

/** Every period there is: a calendar of days, weeks, months, quarters or years, or any dates. */
export function PeriodForm({
  range,
  today,
  onPick,
  children,
}: {
  /** What is on screen. */
  range: ReportRange;
  today: string;
  onPick: (range: ReportRange) => void;
  /** What else is chosen with the period. */
  children?: ReactNode;
}) {
  const [kind, setKind] = useState(range.kind);
  // From "Tháng 10" to "Quý": the calendar opens at the quarter of that month.
  const running = isRunning(range, today);
  const shown =
    kind === range.kind ? range : rangeAt(kind, running ? today : range.to);

  const submitDates = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const from = String(form.get("from"));
    const to = String(form.get("to"));
    if (from && to) onPick(customRange(from, to));
  };

  return (
    <div className="min-w-0 space-y-4">
      <KindTabs
        label="Loại kỳ"
        value={kind}
        onValueChange={setKind}
        custom="Tùy chọn"
      />

      {kind === "custom" ? (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {[7, 30, 90].map((days) => {
              const dates = customRange(addDays(today, 1 - days), today);
              return (
                <Button
                  key={days}
                  type="button"
                  variant="outline"
                  aria-pressed={dates.query === range.query}
                  className="px-2 aria-pressed:border-primary aria-pressed:bg-accent"
                  onClick={() => onPick(dates)}
                >
                  {days} ngày qua
                </Button>
              );
            })}
          </div>
          <form onSubmit={submitDates} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {(["from", "to"] as const).map((name) => (
                <Checked
                  key={name}
                  label={name === "from" ? "Từ ngày" : "Đến ngày"}
                >
                  <label className="space-y-1.5 text-sm font-medium">
                    {name === "from" ? "Từ ngày" : "Đến ngày"}
                    <Input
                      type="date"
                      name={name}
                      defaultValue={shown[name]}
                      required
                      className="px-2 font-normal"
                    />
                  </label>
                </Checked>
              ))}
            </div>
            <Button type="submit" className="w-full">
              Xem
            </Button>
          </form>
        </div>
      ) : (
        <>
          <PeriodGrid
            key={kind}
            kind={kind}
            value={shown}
            today={today}
            onPick={onPick}
          />
          {/* A calendar of days has buttons for today and this week of its own. */}
          {kind !== "day" &&
          kind !== "week" &&
          (kind !== range.kind || !running) ? (
            <Button
              variant="outline"
              className="w-full"
              onClick={() => onPick(rangeAt(kind, today))}
            >
              Xem {CURRENT_PERIOD[kind]}
            </Button>
          ) : null}
        </>
      )}

      {children}
    </div>
  );
}
