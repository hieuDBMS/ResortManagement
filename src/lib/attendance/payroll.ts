import {
  byDepartment,
  codesById,
  monthDays,
  totalsOf,
  valuesOf,
  type CodesById,
  type DayValues,
  type Totals,
} from "@/lib/attendance/days";
import type {
  AttendanceSheet,
  Employee,
  OvertimeKind,
  PayrollRules,
  PayrollTerms,
} from "@/lib/attendance/types";

/**
 * Pay of a month (FR-H11 to FR-H14, ADR 0017). Nothing here is stored: a month is
 * worked out from its days, the rules and the salary that hold in it.
 *
 *   daily pay  = salary / days of the month
 *   hourly pay = daily pay / hours per day
 *   pay        = daily pay × (paid days + days off within the allowance)
 *              + overtime hours × hourly pay × rate
 *              + unused days off × daily pay × rate
 */

/** The resort's standard: everybody has two paid days off a month (FR-H11). */
export const DEFAULT_DAYS_OFF = 2;

/** Paid days off per month of a person: their own, those of the rules, or the standard. */
export const allowanceOf = (terms: PayrollTerms, person: string) =>
  terms.pay[person]?.days_off ?? terms.rules?.days_off ?? DEFAULT_DAYS_OFF;

/**
 * Days off taken, chosen by the employee. The free half of "X/2" is half a day off;
 * sick, unpaid and unexcused days are never taken out of the allowance.
 */
export function daysOffTaken(values: DayValues, codes: CodesById): number {
  let taken = 0;
  for (const { code_id } of Object.values(values)) {
    const code = codes.get(code_id);
    if (code?.category === "rest" || code?.category === "work") {
      taken += 1 - code.paid_days;
    }
  }
  return taken;
}

export const RATE: Record<
  OvertimeKind,
  "ot_normal" | "ot_rest_day" | "ot_holiday"
> = {
  normal: "ot_normal",
  rest_day: "ot_rest_day",
  holiday: "ot_holiday",
};
export const OVERTIME_KINDS = Object.keys(RATE) as OvertimeKind[];

export type PayAmounts = {
  /** For the paid days. */
  days: number;
  overtime: number;
  /** For days off that were not taken. */
  unused: number;
  total: number;
};

export type PayRow = {
  person: Employee;
  totals: Totals;
  salary: number | null;
  allowance: number;
  /** Days off taken, and how many of them are paid or over the allowance. */
  off: number;
  paidOff: number;
  over: number;
  /** Paid days off left over; known only once the month is over and marked. */
  unused: number;
  /** Days that are paid, paid days off included. */
  paidDays: number;
  /** Null while the salary or the rules are missing: never shown as 0. */
  pay: PayAmounts | null;
};

export type PaySum = PayAmounts & {
  people: number;
  work: number;
  /** Marked days, to compare the work days with. */
  marked: number;
  overtimeMinutes: number;
  over: number;
  /** People without a salary: the sum is without them. */
  withoutSalary: number;
};

export type PayGroup = {
  id: string;
  name: string;
  rows: PayRow[];
  sum: PaySum;
};

export type Payroll = {
  month: string;
  /** Days of the month: what a salary is divided by. */
  days: number;
  /** The last day of the month has come. */
  finished: boolean;
  closed_at: string | null;
  closed_by_name: string | null;
  terms: PayrollTerms;
  groups: PayGroup[];
  sum: PaySum;
};

export function payOf(
  salary: number,
  days: number,
  rules: PayrollRules,
  counted: {
    paidDays: number;
    overtime: Record<OvertimeKind, number>;
    unused: number;
  },
): PayAmounts {
  const daily = salary / days;
  const hourly = daily / rules.hours_per_day;
  const amounts = {
    days: Math.round(daily * counted.paidDays),
    overtime: Math.round(
      OVERTIME_KINDS.reduce(
        (sum, kind) =>
          sum + (counted.overtime[kind] / 60) * hourly * rules[RATE[kind]],
        0,
      ),
    ),
    unused: Math.round(daily * counted.unused * rules.unused_day_off_rate),
  };
  return {
    ...amounts,
    total: amounts.days + amounts.overtime + amounts.unused,
  };
}

function sumOf(rows: PayRow[]): PaySum {
  const sum: PaySum = {
    days: 0,
    overtime: 0,
    unused: 0,
    total: 0,
    people: rows.length,
    work: 0,
    marked: 0,
    overtimeMinutes: 0,
    over: 0,
    withoutSalary: 0,
  };
  for (const { pay, totals, over, salary } of rows) {
    if (salary === null) sum.withoutSalary += 1;
    if (pay) {
      sum.days += pay.days;
      sum.overtime += pay.overtime;
      sum.unused += pay.unused;
      sum.total += pay.total;
    }
    sum.work += totals.work;
    sum.marked += totals.marked;
    sum.overtimeMinutes += totals.overtimeTotal;
    sum.over += over;
  }
  return sum;
}

export function payrollOf(sheet: AttendanceSheet): Payroll {
  const days = monthDays(sheet.month, sheet.holidays);
  const codes = codesById(sheet.codes);
  const first = days[0].date;
  const last = days[days.length - 1].date;
  const finished = last <= sheet.today;
  const { rules, pay: salaries } = sheet.payroll;

  const rowOf = (person: Employee): PayRow => {
    const values = valuesOf(sheet, person.id);
    const totals = totalsOf(person, values, days, codes, sheet.today);
    const salary = salaries[person.id]?.salary ?? null;
    const allowance = allowanceOf(sheet.payroll, person.id);
    const off = daysOffTaken(values, codes);
    const paidOff = Math.min(off, allowance);
    const wholeMonth =
      person.start_date <= first &&
      (person.end_date === null || person.end_date >= last);
    const unused =
      finished && wholeMonth && totals.missing === 0
        ? Math.max(0, allowance - off)
        : 0;
    const paidDays = totals.paid + paidOff;
    return {
      person,
      totals,
      salary,
      allowance,
      off,
      paidOff,
      over: off - paidOff,
      unused,
      paidDays,
      pay:
        rules && salary !== null
          ? payOf(salary, days.length, rules, {
              paidDays,
              overtime: totals.overtime,
              unused,
            })
          : null,
    };
  };

  const groups = byDepartment(sheet.people).map(({ id, name, people }) => {
    const rows = people.map(rowOf);
    return { id, name, rows, sum: sumOf(rows) };
  });
  return {
    month: sheet.month,
    days: days.length,
    finished,
    closed_at: sheet.closed_at,
    closed_by_name: sheet.closed_by_name,
    terms: sheet.payroll,
    groups,
    sum: sumOf(groups.flatMap((group) => group.rows)),
  };
}
