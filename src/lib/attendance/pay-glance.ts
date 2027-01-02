import {
  codesById,
  dateOf,
  formatDays,
  formatHours,
  monthDays,
  totalsOf,
  valuesOf,
} from "@/lib/attendance/days";
import {
  inTurns,
  payrollOf,
  turnName,
  type Payroll,
  type PayRow,
} from "@/lib/attendance/payroll";
import type { AttendanceSheet } from "@/lib/attendance/types";
import type { Labelled } from "@/lib/domain";
import type { FinanceBook } from "@/lib/finance/books";
import { monthPeriod } from "@/lib/finance/period";
import { formatVND } from "@/lib/format";

/**
 * The pay of a month in a few words for the overview (FR-D13). Every amount comes from
 * `payrollOf()`, as on the payroll screen and in its Excel file, so the three never differ.
 */

export type PayGlance = {
  /** "2026-12" */
  month: string;
  /** "tháng 12/2026" */
  name: string;
  href: string;
  status: Labelled;
  /** Null while no pay can be worked out: never shown as 0. */
  total: number | null;
  /** How complete the total is. A detail is a list of short parts, shown in one line. */
  detail: string[];
  facts: Array<{ label: string; value: string; note: string }>;
  departments: Array<{
    id: string;
    name: string;
    /** The area whose cost it is. */
    book: FinanceBook;
    total: number | null;
    /** Part of all pay, 0 to 1. */
    share: number;
    detail: string[];
    people: Array<{
      id: string;
      name: string;
      detail: string[];
      pay: number | null;
    }>;
  }>;
};

const PATH = "/attendance/payroll";

/**
 * The month to tell about: this one, or the one before until a day of this month is
 * marked. Null when neither has any attendance. A month that is over stands for itself, and
 * one without attendance is nothing to compare with.
 */
export function monthsToShow(
  now: AttendanceSheet,
  before: AttendanceSheet | null,
  running = true,
): { shown: AttendanceSheet; earlier: AttendanceSheet | null } | null {
  const marked = before && lastMarked(before) > 0 ? before : null;
  if (lastMarked(now) > 0) return { shown: now, earlier: marked };
  return running && marked ? { shown: marked, earlier: null } : null;
}

/** The last day of the month that somebody was marked on; 0 for none. */
const lastMarked = (sheet: AttendanceSheet) =>
  Math.max(
    0,
    ...sheet.people.flatMap(({ id }) =>
      Object.keys(valuesOf(sheet, id)).map(Number),
    ),
  );

export function payGlance(sheet: AttendanceSheet): PayGlance {
  const payroll = payrollOf(sheet);
  const { sum, terms, groups } = payroll;
  const month = monthPeriod(payroll.month);
  const rows = groups.flatMap((group) => group.rows);
  const to = lastMarked(sheet);
  const gaps = gapsUpTo(sheet, dateOf(month.key, Math.max(1, to)));
  const known = (of: { people: number; withoutSalary: number }) =>
    terms.rules !== null && of.people > of.withoutSalary;
  const waiting = [...gaps.values()].filter((days) => days > 0).length;

  return {
    month: month.key,
    name: month.label.toLowerCase(),
    href: `${PATH}?month=${month.key}`,
    status: statusOf(payroll),
    total: known(sum) ? sum.total : null,
    detail: [
      terms.rules
        ? `Đã tính ${sum.people - sum.withoutSalary}/${sum.people} người`
        : "Chưa có quy tắc tính lương",
      payroll.closed_at
        ? null
        : `chấm công đến ${to}/${Number(month.key.slice(5))}`,
      waiting > 0 ? `${waiting} người còn ngày chưa chấm` : null,
    ].filter(given),
    facts: factsOf(payroll, rows),
    departments: groups.map((group) => ({
      id: group.id,
      name: group.name,
      book: group.book,
      total: known(group.sum) ? group.sum.total : null,
      share: sum.total > 0 ? group.sum.total / sum.total : 0,
      detail: [
        `${group.sum.people} người`,
        `${formatDays(group.sum.work)} công`,
        group.sum.over > 0
          ? `nghỉ quá mức ${formatDays(group.sum.over)} ngày`
          : null,
      ].filter(given),
      people: group.rows.map((row) => ({
        id: row.person.id,
        name: row.person.full_name,
        detail: personDetail(row, gaps.get(row.person.id) ?? 0),
        pay: row.pay?.total ?? null,
      })),
    })),
  };
}

/**
 * Days of each person without a mark up to the last day that was marked: forgotten ones,
 * not those that nobody has come to yet.
 */
function gapsUpTo(sheet: AttendanceSheet, date: string): Map<string, number> {
  const days = monthDays(sheet.month, sheet.holidays);
  const codes = codesById(sheet.codes);
  const until = date < sheet.today ? date : sheet.today;
  return new Map(
    sheet.people.map((person) => [
      person.id,
      totalsOf(person, valuesOf(sheet, person.id), days, codes, until).missing,
    ]),
  );
}

function statusOf({ closed_at, finished }: Payroll): Labelled {
  if (closed_at) return { label: "Đã chốt", tone: "good" };
  return finished
    ? { label: "Chưa chốt công", tone: "warning" }
    : { label: "Tạm tính", tone: "info" };
}

function factsOf({ sum, terms }: Payroll, rows: PayRow[]): PayGlance["facts"] {
  const add = (of: (row: PayRow) => number) =>
    rows.reduce((total, row) => total + of(row), 0);
  const saved = add((row) => row.saved);
  const paid = terms.rules?.days_off_paid === true;
  /** What the days off over the allowance cost their people. */
  const taken = Math.round(add(({ over, daily }) => over * (daily ?? 0)));
  return [
    {
      label: "Ngày công",
      value: formatDays(sum.work),
      note: `${sum.people} người`,
    },
    paid
      ? {
          label: "Nghỉ có lương",
          value: `${formatDays(add((row) => row.paidOff + row.leave))} ngày`,
          note:
            saved > 0
              ? `${formatDays(saved)} ngày nghỉ bù cho tháng sau`
              : "Trong số ngày được nghỉ",
        }
      : {
          label: "Ngày nghỉ",
          value: `${formatDays(add((row) => row.off))} ngày`,
          note: "Không tính lương",
        },
    {
      label: "Nghỉ quá mức",
      value: `${formatDays(sum.over)} ngày`,
      note:
        sum.over === 0
          ? "Không ai nghỉ quá"
          : paid && taken > 0
            ? `Trừ ${formatVND(taken)}`
            : "Hơn số ngày được nghỉ",
    },
    {
      label: "Tăng ca",
      value: `${formatHours(sum.overtimeMinutes)} giờ`,
      note:
        sum.overtime > 0 ? formatVND(sum.overtime) : "Không có tiền tăng ca",
    },
  ];
}

const given = (part: string | null): part is string => part !== null;

/** "9.000.000 ₫/tháng", "26 công", "nghỉ 2 ngày có lương" */
export function personDetail(row: PayRow, gap: number): string[] {
  const { salary, wage, share, totals } = row;
  /** Days off that are not paid and not over: rules that pay no day off. */
  const free = row.byDay ? 0 : row.off - row.paidOff - row.over;
  const unpaid = row.marks
    .filter((mark) => mark.paid === 0 && mark.off === 0)
    .reduce((days, mark) => days + mark.count, 0);
  const unit = turnName(share);
  const turns = (days: number) => `${inTurns(days, share)} ${unit}`;
  const rate =
    wage !== null
      ? `${formatVND(wage)}/${unit}`
      : salary !== null
        ? `${formatVND(salary)}/tháng`
        : "Chưa có mức lương";
  return [
    rate,
    share < 1 ? `làm ${turns(totals.work)}` : `${formatDays(totals.work)} công`,
    row.leave > 0 ? `${formatDays(row.leave)} ngày phép, lễ` : null,
    row.paidOff > 0 ? `nghỉ ${turns(row.paidOff)} có lương` : null,
    free > 0 ? `nghỉ ${turns(free)}` : null,
    row.over > 0 ? `nghỉ quá ${turns(row.over)}` : null,
    unpaid > 0 ? `${unpaid} ngày không lương` : null,
    totals.overtimeTotal > 0
      ? `tăng ca ${formatHours(totals.overtimeTotal)} giờ`
      : null,
    gap > 0 ? `${gap} ngày chưa chấm` : null,
  ].filter(given);
}
