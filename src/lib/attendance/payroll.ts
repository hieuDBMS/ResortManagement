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
  AttendanceCode,
  AttendanceSheet,
  Employee,
  OvertimeKind,
  PayrollRules,
  PayrollTerms,
} from "@/lib/attendance/types";

/**
 * Pay of a month (FR-H11 to FR-H14, FR-H17, ADR 0017). Nothing here is stored: a month is
 * worked out from its days, the rules and the salary that hold in it.
 *
 *   daily pay  = salary / days of the month
 *   hourly pay = daily pay / hours per day
 *   pay        = daily pay × paid days (work, annual leave, holidays, paid days off)
 *              + overtime hours × hourly pay × rate
 *
 * Days off are paid up to the allowance of the month and the days saved before; each one
 * more is a day's pay less, half a day half of it. Those not taken are saved as time off
 * in lieu, never paid out. Rules without `days_off_paid` (November 2026) pay no day off.
 *
 * Somebody with a daily wage (FR-H18) gets it for every day worked, half of it for half a
 * day, and for nothing else: no day off, annual leave or holiday is paid or taken off.
 */

/** The resort's standard: everybody may take two days off a month (FR-H11). */
export const DEFAULT_DAYS_OFF = 2;

/** Paid for the days worked, not by the month (FR-H18). */
export const isPaidByDay = (terms: PayrollTerms, person: string) =>
  (terms.pay[person]?.daily_wage ?? null) !== null;

/** Days off a month gives a person: their own, those of the rules, or the standard. */
export const allowanceOf = (terms: PayrollTerms, person: string) =>
  terms.pay[person]?.days_off ?? terms.rules?.days_off ?? DEFAULT_DAYS_OFF;

/** Days off saved in the months before ("nghỉ bù", FR-H17). */
export const carriedOf = (terms: PayrollTerms, person: string) =>
  terms.rules?.days_off_paid ? (terms.carried?.[person] ?? 0) : 0;

/**
 * Days off taken, chosen by the employee. The free half of "X/2" is half a day off;
 * sick, unpaid and unexcused days are never taken out of the allowance.
 */
export function daysOffTaken(values: DayValues, codes: CodesById): number {
  let taken = 0;
  for (const { code_id } of Object.values(values)) {
    const code = codes.get(code_id);
    if (code) taken += offOf(code);
  }
  return taken;
}

const offOf = ({ category, paid_days }: AttendanceCode) =>
  category === "rest" || category === "work" ? 1 - paid_days : 0;

/** How often one symbol was marked in a month, for the steps of the pay (FR-H16). */
export type MarkCount = {
  code: string;
  name: string;
  /** Days marked with it. */
  count: number;
  /** Work days and paid days they make. */
  work: number;
  paid: number;
  /** Days off they make: whole ones, and the free half of a half day. */
  off: number;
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
      mark: {
        code: code.code,
        name: code.name,
        count: 0,
        work: 0,
        paid: 0,
        off: 0,
      },
    };
    entry.mark.count += 1;
    entry.mark.work += code.work_days;
    entry.mark.paid += code.paid_days;
    entry.mark.off += offOf(code);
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
  total: number;
};

export type PayRow = {
  person: Employee;
  totals: Totals;
  /** Days marked with each symbol. */
  marks: MarkCount[];
  /** For the month, or for a day of work; both null: not known yet. */
  salary: number | null;
  wage: number | null;
  /** Days off of this month, and those saved in the months before. */
  allowance: number;
  carried: number;
  /** Days off taken, those of them that are paid, and those over what the person has.
   *  With a daily wage nothing is allowed, paid or over. */
  off: number;
  paidOff: number;
  over: number;
  /** Not taken this month; known only once the whole month is over and marked. */
  earned: number;
  /** Saved for the months after this one. */
  saved: number;
  /** Days that are paid: work, annual leave, holidays and paid days off. */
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
  /** People paid by the day. */
  byDay: number;
  /** People without a salary or wage: the sum is without them. */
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
  daily: number,
  rules: PayrollRules,
  counted: { paidDays: number; overtime: Record<OvertimeKind, number> },
): PayAmounts {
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
  };
  return { ...amounts, total: amounts.days + amounts.overtime };
}

function sumOf(rows: PayRow[]): PaySum {
  const sum: PaySum = {
    days: 0,
    overtime: 0,
    total: 0,
    people: rows.length,
    work: 0,
    marked: 0,
    overtimeMinutes: 0,
    over: 0,
    byDay: 0,
    withoutSalary: 0,
  };
  for (const { pay, totals, over, salary, wage } of rows) {
    if (wage !== null) sum.byDay += 1;
    else if (salary === null) sum.withoutSalary += 1;
    if (pay) {
      sum.days += pay.days;
      sum.overtime += pay.overtime;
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
    const wage = salaries[person.id]?.daily_wage ?? null;
    const byDay = wage !== null;
    const salary = byDay ? null : (salaries[person.id]?.salary ?? null);
    const daily = wage ?? (salary === null ? null : salary / days.length);
    const paid = rules?.days_off_paid === true && !byDay;
    const allowance = byDay ? 0 : allowanceOf(sheet.payroll, person.id);
    const carried = carriedOf(sheet.payroll, person.id);
    const off = daysOffTaken(values, codes);
    const wholeMonth =
      person.start_date <= first &&
      (person.end_date === null || person.end_date >= last);
    // The same sums as days_off_carried() makes for the next month.
    const earned =
      paid && finished && wholeMonth && totals.missing === 0
        ? Math.max(0, allowance - off)
        : 0;
    const paidOff = paid ? Math.min(off, allowance + carried) : 0;
    const paidDays = byDay ? totals.work : totals.paid + paidOff;
    return {
      person,
      totals,
      marks: marksOf(values, codes),
      salary,
      wage,
      allowance,
      carried,
      off,
      paidOff,
      over: byDay ? 0 : Math.max(0, off - allowance - carried),
      earned,
      saved: byDay
        ? carried
        : Math.max(0, carried - Math.max(0, off - allowance)) + earned,
      paidDays,
      pay:
        rules && daily !== null
          ? payOf(daily, rules, {
              paidDays,
              overtime: totals.overtime,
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
