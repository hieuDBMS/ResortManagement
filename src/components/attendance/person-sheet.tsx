"use client";

import { useState } from "react";

import {
  CodeButtons,
  describe,
  TINT,
  totalsLine,
} from "@/components/attendance/parts";
import type { Marks } from "@/components/attendance/use-marks";
import { Field, FormFooter, NativeSelect } from "@/components/finance/fields";
import { RecordSheet } from "@/components/finance/record-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  cellText,
  formatHours,
  isEmployed,
  overtimeKindOn,
  parseHours,
  totalsOf,
  withCode,
  type MonthDay,
} from "@/lib/attendance/days";
import { keyOf } from "@/lib/attendance/draft";
import {
  OVERTIME_KIND,
  type AttendanceSheet,
  type DayValue,
  type Employee,
  type OvertimeKind,
} from "@/lib/attendance/types";
import { WEEKDAYS, WEEKDAY_NAMES } from "@/lib/calendar";
import { cn } from "@/lib/utils";

/** Monday first. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];

/**
 * The month of one person as a calendar, and everything about the chosen day
 * (FR-H04, FR-H05). What is changed here joins the unsaved marks of the screen.
 */
export function PersonSheet({
  sheet,
  person,
  days,
  day,
  marks,
  onDay,
  onClose,
}: {
  sheet: AttendanceSheet;
  person: Employee;
  days: MonthDay[];
  day: number;
  marks: Marks;
  onDay: (day: number) => void;
  onClose: () => void;
}) {
  const values = marks.values[person.id] ?? {};
  const totals = totalsOf(person, values, days, marks.codes, sheet.today);
  const chosen = days[day - 1];
  return (
    <RecordSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={person.full_name}
      description={totalsLine(totals)}
    >
      <div className="flex flex-1 flex-col gap-5 px-4">
        <div>
          <div
            aria-hidden
            className="mb-1 grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground"
          >
            {WEEK.map((weekday) => (
              <span key={weekday}>{WEEKDAYS[weekday]}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((item) => {
              const value = values[item.day];
              const code = value && marks.codes.get(value.code_id);
              return (
                <button
                  key={item.day}
                  type="button"
                  aria-pressed={item.day === day}
                  aria-label={`Ngày ${item.day}, ${WEEKDAY_NAMES[item.weekday]}: ${describe(value, marks.codes)}`}
                  disabled={!isEmployed(person, item.date)}
                  onClick={() => onDay(item.day)}
                  style={
                    item.day === 1
                      ? { gridColumnStart: WEEK.indexOf(item.weekday) + 1 }
                      : undefined
                  }
                  className={cn(
                    "relative flex h-12 min-w-0 flex-col items-center justify-center rounded-md border text-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:border-transparent disabled:opacity-40",
                    code && TINT[code.category],
                    item.day === day && "ring-2 ring-primary",
                  )}
                >
                  <span
                    className={cn(
                      "text-[0.65rem] text-muted-foreground",
                      item.date === sheet.today &&
                        "rounded-full bg-foreground px-1.5 font-semibold text-background",
                    )}
                  >
                    {item.day}
                  </span>
                  <span className="font-medium">
                    {cellText(value, marks.codes) || "·"}
                  </span>
                  {keyOf(person.id, item.day) in marks.open ? (
                    <span
                      aria-hidden
                      className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-primary"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {chosen && isEmployed(person, chosen.date) ? (
          <DayForm
            // Fields are typed in: another day starts them again.
            key={chosen.day}
            sheet={sheet}
            person={person}
            day={chosen}
            value={values[chosen.day]}
            marks={marks}
          />
        ) : null}
        <div aria-hidden className="-mt-4 flex-1" />
        <FormFooter>
          <Button className="w-full" onClick={onClose}>
            {marks.count > 0 ? `Xong (${marks.count} ô chưa lưu)` : "Đóng"}
          </Button>
        </FormFooter>
      </div>
    </RecordSheet>
  );
}

function DayForm({
  sheet,
  person,
  day,
  value,
  marks,
}: {
  sheet: AttendanceSheet;
  person: Employee;
  day: MonthDay;
  value: DayValue | undefined;
  marks: Marks;
}) {
  const [hours, setHours] = useState(
    value?.overtime_minutes ? formatHours(value.overtime_minutes) : "",
  );
  const [note, setNote] = useState(value?.note ?? "");
  const code = value && marks.codes.get(value.code_id);
  const set = (next: DayValue | null) =>
    marks.mark([{ person: person.id, day: day.day, value: next }]);
  const locked = marks.locked || !value;
  const minutes = hours.trim() === "" ? 0 : parseHours(hours);
  const active = sheet.codes.filter(
    (item) => item.is_active || item.id === value?.code_id,
  );

  return (
    <div className="space-y-4">
      <div className="flex min-h-9 items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          {WEEKDAY_NAMES[day.weekday]}, ngày {day.day}
          {day.holiday ? ` · ${day.holiday}` : ""}
        </h3>
        {value && !marks.locked ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setHours("");
              setNote("");
              set(null);
            }}
          >
            Xóa công ngày này
          </Button>
        ) : null}
      </div>
      <CodeButtons
        withNames
        label="Ký hiệu"
        codes={active}
        current={value?.code_id}
        disabled={marks.locked}
        onPick={(picked) => set(withCode(picked, value))}
      />
      {marks.state.message && !marks.state.ok ? (
        <p role="alert" className="text-sm text-destructive">
          {marks.state.message}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-4">
        <Field
          id="overtime"
          label="Tăng ca (giờ)"
          error={minutes === null ? "Ví dụ: 2 hoặc 1,5." : undefined}
        >
          <Input
            id="overtime"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            disabled={locked}
            aria-invalid={minutes === null}
            value={hours}
            onChange={(event) => {
              const typed = event.target.value;
              setHours(typed);
              const next = typed.trim() === "" ? 0 : parseHours(typed);
              if (next === null || !value) return;
              set({
                ...value,
                overtime_minutes: next,
                overtime_kind:
                  next > 0
                    ? (value.overtime_kind ?? overtimeKindOn(day, person, code))
                    : null,
              });
            }}
          />
        </Field>
        <Field id="overtime_kind" label="Loại tăng ca">
          <NativeSelect
            id="overtime_kind"
            disabled={locked || !value?.overtime_kind}
            value={value?.overtime_kind ?? ""}
            placeholder="—"
            onChange={(event) => {
              const kind = event.target.value as OvertimeKind | "";
              if (value && kind) set({ ...value, overtime_kind: kind });
            }}
            options={Object.entries(OVERTIME_KIND).map(([key, label]) => ({
              value: key,
              label,
            }))}
          />
        </Field>
        {(["time_in", "time_out"] as const).map((name) => (
          <Field
            key={name}
            id={name}
            label={name === "time_in" ? "Giờ vào" : "Giờ ra"}
          >
            <Input
              id={name}
              type="time"
              disabled={locked}
              value={value?.[name] ?? ""}
              onChange={(event) =>
                value && set({ ...value, [name]: event.target.value || null })
              }
            />
          </Field>
        ))}
      </div>
      <Field id="note" label="Ghi chú">
        <Textarea
          id="note"
          rows={2}
          maxLength={500}
          disabled={locked}
          value={note}
          placeholder={locked && !marks.locked ? "Chọn ký hiệu trước" : ""}
          onChange={(event) => {
            setNote(event.target.value);
            if (value) {
              set({ ...value, note: event.target.value.trim() || null });
            }
          }}
        />
      </Field>
    </div>
  );
}
