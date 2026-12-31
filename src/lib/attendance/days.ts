import type {
  AttendanceCode,
  AttendanceSheet,
  DayValue,
  Employee,
  PersonPay,
  Holiday,
  OvertimeKind,
} from "@/lib/attendance/types";
import { weekdayOf } from "@/lib/calendar";
import { BOOK_ORDER, BOOKS, type FinanceBook } from "@/lib/finance/books";
import { monthPeriod } from "@/lib/finance/period";

/** Days of a month, the symbols written in them, and their totals. */

export type MonthDay = {
  /** 1 to 31 */
  day: number;
  date: string;
  /** 0 is Sunday. */
  weekday: number;
  holiday: string | null;
};

export const dateOf = (month: string, day: number) =>
  `${month}-${String(day).padStart(2, "0")}`;

export function monthDays(month: string, holidays: Holiday[]): MonthDay[] {
  const names = new Map(holidays.map(({ day, name }) => [day, name]));
  return Array.from({ length: monthPeriod(month).days }, (_, i) => {
    const date = dateOf(month, i + 1);
    return {
      day: i + 1,
      date,
      weekday: weekdayOf(date),
      holiday: names.get(date) ?? null,
    };
  });
}

type Dates = Pick<Employee, "start_date" | "end_date">;
export const isEmployed = ({ start_date, end_date }: Dates, date: string) =>
  start_date <= date && (end_date === null || date <= end_date);

/** Employed on at least one day of the month. */
export function worksIn(person: Dates, month: string): boolean {
  const { from, to } = monthPeriod(month);
  return (
    person.start_date <= to &&
    (person.end_date === null || person.end_date >= from)
  );
}

/** The kind of overtime proposed for a day; it can be corrected. */
export function overtimeKindOn(
  day: Pick<MonthDay, "weekday" | "holiday">,
  person: Pick<Employee, "usual_day_off">,
  code?: AttendanceCode,
): OvertimeKind {
  if (day.holiday !== null || code?.category === "holiday") return "holiday";
  if (code?.category === "rest" || person.usual_day_off === day.weekday) {
    return "rest_day";
  }
  return "normal";
}

// ---------------------------------------------------------------- "X+2"

const hours = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
/** 90 → "1,5" */
export const formatHours = (minutes: number) => hours.format(minutes / 60);

/** "1,5" → 90; null when it is not a number of hours up to 24. */
export function parseHours(text: string): number | null {
  const typed = text.trim().replace(",", ".");
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(typed)) return null;
  const minutes = Math.round(Number(typed) * 60);
  return minutes <= 1440 ? minutes : null;
}

export type CodesById = Map<string, AttendanceCode>;
export const codesById = (codes: AttendanceCode[]): CodesById =>
  new Map(codes.map((code) => [code.id, code]));

/** "X", "X+1,5"; "" for a day that is not marked. */
export function cellText(
  value: Pick<DayValue, "code_id" | "overtime_minutes"> | null | undefined,
  codes: CodesById,
): string {
  if (!value) return "";
  const code = codes.get(value.code_id)?.code ?? "?";
  return value.overtime_minutes > 0
    ? `${code}+${formatHours(value.overtime_minutes)}`
    : code;
}

/**
 * Reads what was typed or pasted in a cell: null clears it, a string says what
 * is wrong. Symbols are never guessed: "ò" (what a Vietnamese keyboard makes of
 * "of") is not "O".
 */
export function parseCell(
  text: string,
  codes: AttendanceCode[],
  day: MonthDay,
  person: Pick<Employee, "usual_day_off">,
): DayValue | null | string {
  const typed = text.normalize("NFC").replace(/\s+/g, "").toUpperCase();
  if (!typed) return null;
  const [symbol, overtime, ...rest] = typed.split("+");
  const code = codes.find((c) => c.is_active && c.code === symbol);
  if (!code || rest.length > 0) return `Không có ký hiệu “${text.trim()}”.`;
  const minutes = overtime === undefined ? 0 : parseHours(overtime);
  if (minutes === null) {
    return `Giờ tăng ca trong “${text.trim()}” không đúng, ví dụ: X+2.`;
  }
  return {
    code_id: code.id,
    overtime_minutes: minutes,
    overtime_kind: minutes > 0 ? overtimeKindOn(day, person, code) : null,
    time_in: null,
    time_out: null,
    note: null,
  };
}

/** Why a value cannot be recorded, as the database would say; null when it can. */
export function whyNot(
  person: Dates & { full_name: string },
  date: string,
  value: DayValue | null,
  codes: CodesById,
  today: string,
): string | null {
  if (!isEmployed(person, date)) {
    return `${person.full_name} không làm việc ngày này.`;
  }
  if (
    value &&
    date > today &&
    (codes.get(value.code_id)?.category === "work" ||
      value.overtime_minutes > 0)
  ) {
    return "Ngày chưa tới chỉ ghi được ngày nghỉ.";
  }
  return null;
}

/** A symbol for a day; what is there keeps its overtime, times and note. */
export function withCode(
  code: AttendanceCode,
  current: DayValue | null | undefined,
): DayValue {
  return {
    code_id: code.id,
    overtime_minutes: current?.overtime_minutes ?? 0,
    overtime_kind: current?.overtime_kind ?? null,
    time_in: current?.time_in ?? null,
    time_out: current?.time_out ?? null,
    note: current?.note ?? null,
  };
}

const plain = (code: AttendanceCode) => withCode(code, null);

/** The buttons next to a name: the first four symbols, on a holiday that of the holiday first. */
export function quickCodes(
  codes: AttendanceCode[],
  day: Pick<MonthDay, "holiday">,
): AttendanceCode[] {
  const active = codes.filter((code) => code.is_active);
  if (day.holiday === null) return active.slice(0, 4);
  const holiday = active.filter((code) => code.category === "holiday");
  return [...new Set([...holiday, ...active])].slice(0, 4);
}

/**
 * Paid for the days worked and nothing else (FR-H18). A daily wage with days off of its
 * own pays those too, like a salary (FR-H20).
 */
export const onlyDaysWorked = (pay?: PersonPay): boolean =>
  (pay?.daily_wage ?? null) !== null && (pay?.days_off ?? null) === null;

/**
 * What "Điền ô trống" writes: the usual day off as a day off, a public holiday as
 * one, any other day as a full day, or half of it for who works one session a day
 * (FR-H19). Somebody paid only for what was worked was not there on a day without a mark (FR-H18): a
 * full day would be money for nothing. Null for a day still to come: nobody knows yet.
 */
export function usualValue(
  day: MonthDay,
  person: Employee,
  codes: AttendanceCode[],
  today: string,
  pay?: PersonPay,
): DayValue | null {
  if (day.date > today || !isEmployed(person, day.date)) return null;
  const first = (test: (code: AttendanceCode) => boolean) =>
    codes.find((code) => code.is_active && test(code));
  const paidByDay = onlyDaysWorked(pay);
  const workDays = pay?.half_day ? 0.5 : 1;
  const rest = paidByDay || person.usual_day_off === day.weekday;
  const code =
    day.holiday !== null && !paidByDay
      ? first((c) => c.category === "holiday")
      : rest
        ? first((c) => c.category === "rest")
        : first(
            (c) =>
              c.category === "work" &&
              c.work_days === workDays &&
              c.paid_days === workDays,
          );
  return code ? plain(code) : null;
}

// ---------------------------------------------------------------- Totals

export type Totals = {
  work: number;
  /** Paid leave, the half of "X/P" included. */
  leave: number;
  holiday: number;
  sick: number;
  /** Days without pay: agreed or not. */
  unpaid: number;
  absent: number;
  rest: number;
  /** Paid days, work included. */
  paid: number;
  /** Minutes. */
  overtime: Record<OvertimeKind, number>;
  overtimeTotal: number;
  marked: number;
  /** Days up to today that are not marked. */
  missing: number;
};

export type DayValues = Record<number, DayValue>;

/** The totals of one person in a month. */
export function totalsOf(
  person: Dates,
  values: DayValues,
  days: MonthDay[],
  codes: CodesById,
  today: string,
): Totals {
  const totals: Totals = {
    work: 0,
    leave: 0,
    holiday: 0,
    sick: 0,
    unpaid: 0,
    absent: 0,
    rest: 0,
    paid: 0,
    overtime: { normal: 0, rest_day: 0, holiday: 0 },
    overtimeTotal: 0,
    marked: 0,
    missing: 0,
  };
  for (const { day, date } of days) {
    const value = values[day];
    if (!value) {
      if (date <= today && isEmployed(person, date)) totals.missing += 1;
      continue;
    }
    totals.marked += 1;
    if (value.overtime_kind) {
      totals.overtime[value.overtime_kind] += value.overtime_minutes;
      totals.overtimeTotal += value.overtime_minutes;
    }
    const code = codes.get(value.code_id);
    if (!code) continue;
    totals.work += code.work_days;
    totals.paid += code.paid_days;
    const paidOff = code.paid_days - code.work_days;
    if (code.category === "holiday") totals.holiday += paidOff;
    else totals.leave += paidOff;
    if (
      code.category === "sick" ||
      code.category === "unpaid" ||
      code.category === "absent" ||
      code.category === "rest"
    ) {
      totals[code.category] += 1;
    }
  }
  return totals;
}

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
/** 16.5 → "16,5" */
export const formatDays = (days: number) => number.format(days);

/** Overtime in a month above which closing warns (40 hours). */
export const OVERTIME_WARNING_MINUTES = 40 * 60;

export type PeopleGroup = {
  id: string;
  name: string;
  /** Whose pay it is (FR-F29). */
  book: FinanceBook;
  people: Employee[];
};

/**
 * Where somebody stands in the lists of attendance and pay (FR-H21): the restaurant and the
 * rooms are one group, the resort; elsewhere everybody is under their department.
 */
export const groupOf = ({
  book,
  department_id,
  department,
}: Employee): Pick<PeopleGroup, "id" | "name"> =>
  book === "resort"
    ? { id: book, name: BOOKS.resort.name }
    : { id: department_id, name: department };

/** People by group, the resort first, in the order of their code. */
export function byDepartment(people: Employee[]): PeopleGroup[] {
  const groups = new Map<string, PeopleGroup>();
  for (const person of people) {
    const { id, name } = groupOf(person);
    const group = groups.get(id);
    if (group) group.people.push(person);
    else groups.set(id, { id, name, book: person.book, people: [person] });
  }
  return [...groups.values()].sort(
    (a, b) =>
      BOOK_ORDER.indexOf(a.book) - BOOK_ORDER.indexOf(b.book) ||
      a.name.localeCompare(b.name, "vi"),
  );
}

/** The days of a sheet without their versions, for totals and files. */
export const valuesOf = (sheet: AttendanceSheet, id: string): DayValues =>
  sheet.days[id] ?? {};
