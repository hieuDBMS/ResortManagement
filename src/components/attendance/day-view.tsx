"use client";

import { CheckCheck, MoreHorizontal } from "lucide-react";
import { memo } from "react";

import { CodeButtons, describe } from "@/components/attendance/parts";
import type { Marks } from "@/components/attendance/use-marks";
import { StatusBadge } from "@/components/manager/status-badge";
import { useRowLimit } from "@/components/manager/use-row-limit";
import { Button } from "@/components/ui/button";
import {
  byDepartment,
  cellText,
  isEmployed,
  quickCodes,
  usualValue,
  withCode,
  type CodesById,
  type MonthDay,
} from "@/lib/attendance/days";
import { keyOf, type Edit } from "@/lib/attendance/draft";
import {
  allowanceOf,
  carriedOf,
  daysOffTaken,
  inTurns,
  isPaidByDay,
  shareOf,
  turnName,
} from "@/lib/attendance/payroll";
import {
  CATEGORY,
  type AttendanceCode,
  type AttendanceSheet,
  type DayValue,
  type Employee,
} from "@/lib/attendance/types";

/** Marking one day, person by person: made for a phone (FR-H03). */
export function DayView({
  sheet,
  day,
  people,
  marks,
  onOpen,
}: {
  sheet: AttendanceSheet;
  day: MonthDay;
  /** After search and filter. */
  people: Employee[];
  marks: Marks;
  onOpen: (person: string, day: number) => void;
}) {
  const here = byDepartment(
    people.filter((person) => isEmployed(person, day.date)),
  );
  const all = here.flatMap((group) => group.people);
  const { visible, more } = useRowLimit(all);
  const shown = new Set(visible);
  const { mark, values, locked, codes, open } = marks;

  const done = all.filter((person) => values[person.id]?.[day.day]).length;
  const rest: Edit[] = all.flatMap((person) => {
    if (values[person.id]?.[day.day]) return [];
    const value = usualValue(
      day,
      person,
      sheet.codes,
      sheet.today,
      sheet.payroll.pay[person.id],
    );
    return value ? [{ person: person.id, day: day.day, value }] : [];
  });
  // "5 X, 1 OFF": what the button is about to write.
  const kinds = new Map<string, number>();
  for (const { value } of rest) {
    const text = cellText(value, codes);
    kinds.set(text, (kinds.get(text) ?? 0) + 1);
  }
  const quick = quickCodes(sheet.codes, day);
  /** "đã nghỉ 1/4 ngày (2 ngày bù)": employees choose their days off themselves (FR-H13). */
  const daysOff = (person: string) => {
    const share = shareOf(sheet.payroll, person);
    const unit = turnName(share);
    if (isPaidByDay(sheet.payroll, person)) return `tính lương theo ${unit}`;
    const taken = daysOffTaken(values[person] ?? {}, codes, share);
    const carried = carriedOf(sheet.payroll, person);
    if (taken === 0 && carried === 0) return null;
    const allowed = allowanceOf(sheet.payroll, person) + carried;
    return `đã nghỉ ${inTurns(taken, share)}/${inTurns(allowed, share)} ${unit}${carried > 0 ? ` (${inTurns(carried, share)} ${unit} bù)` : ""}`;
  };

  if (all.length === 0) {
    return (
      <p className="panel px-4 py-10 text-center text-sm text-muted-foreground">
        Không có nhân viên nào phù hợp trong ngày này.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 panel p-4 sm:flex-row sm:items-center">
        <p className="flex-1 text-sm">
          <strong className="text-xl tabular-nums">
            {done}/{all.length}
          </strong>{" "}
          người đã chấm
          {day.holiday ? ` · Ngày lễ: ${day.holiday}` : ""}
        </p>
        {locked ? null : (
          <Button
            disabled={rest.length === 0}
            onClick={() => mark(rest)}
            className="whitespace-normal"
          >
            <CheckCheck aria-hidden />
            {rest.length > 0
              ? `Điền ${rest.length} người còn lại (${[...kinds].map(([text, n]) => `${n} ${text}`).join(", ")})`
              : day.date > sheet.today
                ? "Ngày chưa tới"
                : "Đã chấm đủ"}
          </Button>
        )}
      </div>

      {here.map((group) => {
        const rows = group.people.filter((person) => shown.has(person));
        if (rows.length === 0) return null;
        return (
          <section key={group.id} aria-label={group.name}>
            <h2 className="mb-2 px-1 text-xs font-medium text-muted-foreground">
              {group.name} · {group.people.length} người
            </h2>
            <ul className="divide-y panel">
              {rows.map((person) => (
                <PersonRow
                  key={person.id}
                  person={person}
                  day={day.day}
                  value={values[person.id]?.[day.day]}
                  daysOff={daysOff(person.id)}
                  changed={keyOf(person.id, day.day) in open}
                  quick={quick}
                  codes={codes}
                  locked={locked}
                  mark={mark}
                  onOpen={onOpen}
                />
              ))}
            </ul>
          </section>
        );
      })}
      {more}
    </div>
  );
}

const PersonRow = memo(function PersonRow({
  person,
  day,
  value,
  daysOff,
  changed,
  quick,
  codes,
  locked,
  mark,
  onOpen,
}: {
  person: Employee;
  day: number;
  value: DayValue | undefined;
  daysOff: string | null;
  changed: boolean;
  quick: AttendanceCode[];
  codes: CodesById;
  locked: boolean;
  mark: Marks["mark"];
  onOpen: (person: string, day: number) => void;
}) {
  const code = value && codes.get(value.code_id);
  return (
    <li className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-4 sm:px-4">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium wrap-break-word sm:truncate">
            {person.full_name}
          </p>
          {/* A phone shows all of it, in two lines if it must. */}
          <p className="text-xs text-pretty text-muted-foreground sm:truncate">
            {[person.code, daysOff, person.job_title, value?.note]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-1.5">
          {changed ? (
            <span className="text-xs text-muted-foreground">chưa lưu</span>
          ) : null}
          <StatusBadge
            label={
              value && code
                ? value.overtime_minutes > 0
                  ? `${code.name} ${cellText(value, codes).slice(code.code.length)}h`
                  : code.name
                : "Chưa chấm"
            }
            tone={code ? CATEGORY[code.category].tone : "neutral"}
            className={
              value ? undefined : "border-dashed text-muted-foreground"
            }
          />
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        {locked ? null : (
          <div className="flex-1 sm:w-60 sm:flex-none">
            <CodeButtons
              label={`Chấm công ${person.full_name}`}
              codes={quick}
              current={value?.code_id}
              onPick={(picked) =>
                mark([
                  {
                    person: person.id,
                    day,
                    // The same symbol again clears the day.
                    value:
                      picked.id === value?.code_id
                        ? null
                        : withCode(picked, value),
                  },
                ])
              }
            />
          </div>
        )}
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Chi tiết ngày công của ${person.full_name}: ${describe(value, codes)}`}
          onClick={() => onOpen(person.id, day)}
        >
          <MoreHorizontal aria-hidden />
        </Button>
      </div>
    </li>
  );
});
