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
 *   pay        = daily pay × paid days (work, annual leave, holidays)
 *              + overtime hours × hourly pay × rate
 *              + unused days off × daily pay × rate
 *
 * Days off within the allowance are allowed, not paid (FR-H11, changed 2026-12-22): a
 * full month of work earns the salary, a day off is a day less.
 */

/** The resort's standard: everybody may take two days off a month, unpaid (FR-H11). */
export const DEFAULT_DAYS_OFF = 2;

/** Days off a person may take in a month: their own, those of the rules, or the standard. */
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

/** How often one symbol was marked in a month, for the steps of the pay (FR-H16). */
export type MarkCount = {
  code: string;
  name: string;
  /** Days marked with it. */
  count: number;
  /** Work days and paid days they make. */
  work: number;
  paid: number;
};

/** The symbols marked in a month, in the order of the symbols list. */
export function marksOf(values: DayValues, codes: CodesById): MarkCount[] {
  const counts = new Map<
    string,
    { count: number; order: number; mark: MarkCount }
  >();
  for (const { code_id } of Object.values(values)) {
    const code = codes.get(code_id);
    if (!code) continue;
    const entry = counts.get(code.id) ?? {
      count: 0,
      order: code.sort_order,
      mark: { code: code.code, name: code.name, count: 0, work: 0, paid: 0 },
    };
    entry.mark.count += 1;
    entry.mark.work += code.work_days;
    entry.mark.paid += code.paid_days;
    counts.set(code.id, entry);
  }
  return [...counts.values()]
    .sort((a, b) => a.order - b.order || a.mark.code.localeCompare(b.mark.code))
    .map(({ mark }) => mark);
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
  /** Days marked with each symbol. */
  marks: MarkCount[];
  salary: number | null;
  allowance: number;
  /** Days off taken, and how many of them are over the allowance. Neither is paid. */
  off: number;
  over: number;
  /** Allowed days off left over; known only once the month is over and marked. */
  unused: number;
  /** Days that are paid: work, annual leave and holidays. */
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
    const wholeMonth =
      person.start_date <= first &&
      (person.end_date === null || person.end_date >= last);
    const unused =
      finished && wholeMonth && totals.missing === 0
        ? Math.max(0, allowance - off)
        : 0;
    const paidDays = totals.paid;
    return {
      person,
      totals,
      marks: marksOf(values, codes),
      salary,
      allowance,
      off,
      over: Math.max(0, off - allowance),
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
