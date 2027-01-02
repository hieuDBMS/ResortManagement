import {
  codesById,
  formatDays,
  monthDays,
  totalsOf,
  valuesOf,
} from "@/lib/attendance/days";
import { personDetail } from "@/lib/attendance/pay-glance";
import {
  inTurns,
  payOf,
  payrollOf,
  turnName,
  type PayRow,
} from "@/lib/attendance/payroll";
import type { AttendanceSheet } from "@/lib/attendance/types";
import type { FinanceBook } from "@/lib/finance/books";

/**
 * What the people of one area have to be paid for a month (FR-D17). A month that is over and
 * marked costs what the payroll says. A day that nobody marked would make the pay too low, and
 * the target with it: who has a salary is taken to have come. Who is paid for the days worked
 * only is taken to come as often as the month before, until the month is over.
 */
export type PayDue = {
  /** "2026-12" */
  month: string;
  amount: number;
  state: "closed" | "counted" | "expected";
  people: Array<{
    id: string;
    name: string;
    /** Null while there is no salary or wage: it is not in `amount`. */
    amount: number | null;
    /** How it comes about, in short parts for one line. */
    detail: string[];
  }>;
  /** Days of a month that is over that nobody marked, of those who have a salary. */
  unmarked: number;
};

/** Null when nobody works there, or nothing says yet what they are paid. */
export function payDue(
  sheet: AttendanceSheet,
  /** The month before, for those paid by the day. */
  before: AttendanceSheet | null,
  book: FinanceBook,
): PayDue | null {
  const rules = sheet.payroll.rules;
  const rows = rowsOf(sheet, book);
  if (!rules || rows.every((row) => row.pay === null)) return null;

  const days = monthDays(sheet.month, sheet.holidays);
  const last = days[days.length - 1].date;
  const closed = sheet.closed_at !== null;
  const over = closed || last < sheet.today;
  if (over && rows.every((row) => row.totals.marked === 0)) return null;

  const codes = codesById(sheet.codes);
  const earlier = new Map(
    before ? rowsOf(before, book).map((row) => [row.person.id, row]) : [],
  );
  const people = rows.map((row) => {
    const { person, pay, daily, totals, paidDays, byDay, share } = row;
    const one = { id: person.id, name: person.full_name };
    if (pay === null || daily === null) {
      return { ...one, amount: null, detail: ["Chưa có mức lương"] };
    }
    const gap = byDay || closed ? 0 : totals.missing;
    if (over && gap === 0) {
      return { ...one, amount: pay.total, detail: personDetail(row, 0) };
    }
    const values = valuesOf(sheet, person.id);
    const expected = byDay
      ? Math.max(paidDays, earlier.get(person.id)?.paidDays ?? 0)
      : paidDays + totalsOf(person, values, days, codes, last).missing;
    return {
      ...one,
      amount: payOf(daily, rules, {
        paidDays: expected,
        overtime: totals.overtime,
      }).total,
      detail: over
        ? personDetail(row, gap)
        : [
            personDetail(row, 0)[0],
            byDay
              ? `dự kiến ${inTurns(expected, share)} ${turnName(share)}`
              : row.over > 0
                ? `nghỉ quá ${inTurns(row.over, share)} ${turnName(share)}`
                : `dự kiến đủ ${formatDays(expected)} ngày`,
          ],
    };
  });
  return {
    month: sheet.month,
    amount: people.reduce((sum, { amount }) => sum + (amount ?? 0), 0),
    state: closed ? "closed" : over ? "counted" : "expected",
    people,
    unmarked:
      over && !closed
        ? rows.reduce(
            (sum, { byDay, totals }) => sum + (byDay ? 0 : totals.missing),
            0,
          )
        : 0,
  };
}

const rowsOf = (sheet: AttendanceSheet, book: FinanceBook): PayRow[] =>
  payrollOf(sheet).groups.flatMap((group) =>
    group.book === book ? group.rows : [],
  );
