"use client";

import { Undo2 } from "lucide-react";

import type { Marks } from "@/components/attendance/use-marks";
import { FormMessage, SlowNote } from "@/components/finance/fields";
import { Button } from "@/components/ui/button";
import {
  formatDays,
  formatHours,
  type CodesById,
  type Totals,
} from "@/lib/attendance/days";
import {
  CATEGORY,
  type AttendanceCategory,
  type AttendanceCode,
  type DayValue,
} from "@/lib/attendance/types";
import { cn } from "@/lib/utils";

/** Small building blocks shared by the attendance views. */

/** A light tint behind a symbol. The symbol itself always says what it is. */
export const TINT: Record<AttendanceCategory, string> = {
  work: "bg-status-good/12",
  paid_leave: "bg-status-info/15",
  holiday: "bg-status-info/15",
  rest: "bg-muted",
  sick: "bg-status-warning/25",
  unpaid: "bg-status-serious/25",
  absent: "bg-status-critical/20",
};

/** "Đủ công, tăng ca 2 giờ": what a symbol says to a screen reader. */
export function describe(
  value: DayValue | undefined,
  codes: CodesById,
): string {
  if (!value) return "Chưa chấm";
  const name = codes.get(value.code_id)?.name ?? "Không rõ";
  return [
    name,
    value.overtime_minutes > 0
      ? `tăng ca ${formatHours(value.overtime_minutes)} giờ`
      : null,
    value.note ? `ghi chú: ${value.note}` : null,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Buttons with symbols; the one that is set is pressed. */
export function CodeButtons({
  codes,
  current,
  disabled,
  onPick,
  withNames = false,
  label,
}: {
  codes: AttendanceCode[];
  current?: string;
  disabled?: boolean;
  onPick: (code: AttendanceCode) => void;
  withNames?: boolean;
  /** Whose day it is, for screen readers. */
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        withNames
          ? "grid grid-cols-2 gap-2"
          : "grid auto-cols-fr grid-flow-col gap-1.5",
      )}
    >
      {codes.map((code) => {
        const pressed = code.id === current;
        return (
          <button
            key={code.id}
            type="button"
            aria-pressed={pressed}
            aria-label={`${code.code}: ${code.name}`}
            title={code.name}
            disabled={disabled}
            onClick={() => onPick(code)}
            className={cn(
              "flex h-9 min-w-11 items-center justify-center gap-2 rounded-md border px-2 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 pointer-coarse:h-11",
              withNames && "h-11 justify-start",
              pressed
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-background hover:bg-accent",
            )}
          >
            {withNames ? (
              <>
                <span
                  className={cn(
                    "min-w-9 rounded px-1 py-0.5 text-center text-xs",
                    !pressed && TINT[code.category],
                  )}
                >
                  {code.code}
                </span>
                {/* A long name takes two lines; it is never cut off. */}
                <span className="min-w-0 text-left leading-tight font-normal">
                  {code.name}
                </span>
              </>
            ) : (
              code.code
            )}
          </button>
        );
      })}
    </div>
  );
}

/** "17 công · phép 1 · tăng ca 2h · thiếu 3" */
export function totalsLine(totals: Totals): string {
  const off = totals.leave + totals.holiday;
  const away = totals.sick + totals.unpaid + totals.absent;
  return [
    `${formatDays(totals.work)} công`,
    off > 0 ? `nghỉ có lương ${formatDays(off)}` : null,
    totals.rest > 0 ? `nghỉ ${totals.rest}` : null,
    away > 0 ? `nghỉ khác ${away}` : null,
    totals.overtimeTotal > 0
      ? `tăng ca ${formatHours(totals.overtimeTotal)}h`
      : null,
    totals.missing > 0 ? `thiếu ${totals.missing}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** What each symbol means, below a grid. */
export function Legend({ codes }: { codes: AttendanceCode[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
      {codes.map((code) => (
        <li key={code.id} className="flex items-center gap-1.5">
          <span
            className={cn(
              "min-w-7 rounded px-1 py-0.5 text-center font-medium text-foreground",
              TINT[code.category],
            )}
          >
            {code.code}
          </span>
          {code.name}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span className="rounded border px-1 py-0.5 font-medium text-foreground">
          X+2
        </span>
        Thêm 2 giờ tăng ca
      </li>
    </ul>
  );
}

export const categoryName = (code: AttendanceCode) =>
  CATEGORY[code.category].label;

/**
 * Unsaved marks, at the bottom of the screen above the tab bar. It covers nothing:
 * the views leave room for it.
 */
export function SaveBar({ marks }: { marks: Marks }) {
  const { count, conflicts, state, pending } = marks;
  if (count === 0) return null;
  return (
    <div
      role="region"
      aria-label="Thay đổi chưa lưu"
      className="floating-bar print:hidden"
    >
      <div className="space-y-2">
        {conflicts.length > 0 ? (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-2 text-sm"
          >
            <span className="basis-full sm:flex-1 sm:basis-0">
              Người khác đã sửa {conflicts.length} ô bạn đang sửa.
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => marks.settle("theirs")}
            >
              Lấy bản của họ
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => marks.settle("mine")}
            >
              Giữ bản của tôi
            </Button>
          </div>
        ) : (
          <FormMessage ok={state.ok} message={state.message} />
        )}
        <SlowNote pending={pending} />
        <div className="flex items-center gap-2">
          <span className="flex-1 pl-1 text-sm font-medium tabular-nums">
            {count} ô chưa lưu
          </span>
          <Button
            variant="outline"
            disabled={pending || !marks.canUndo}
            onClick={marks.undo}
          >
            <Undo2 aria-hidden />
            Hoàn tác
          </Button>
          <Button
            className="min-w-24"
            disabled={pending || conflicts.length > 0}
            onClick={marks.save}
          >
            {pending ? "Đang lưu..." : "Lưu"}
          </Button>
        </div>
      </div>
    </div>
  );
}
