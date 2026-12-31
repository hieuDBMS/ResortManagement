import type { Labelled } from "@/lib/domain";
import type { FinanceBook } from "@/lib/finance/books";

/** Attendance (FR-H01 to FR-H10, ADR 0016). */

export type AttendanceCategory =
  "work" | "paid_leave" | "holiday" | "rest" | "sick" | "unpaid" | "absent";
export type OvertimeKind = "normal" | "rest_day" | "holiday";

export const CATEGORY: Record<AttendanceCategory, Labelled> = {
  work: { label: "Đi làm", tone: "good" },
  paid_leave: { label: "Nghỉ có lương", tone: "info" },
  holiday: { label: "Nghỉ lễ", tone: "info" },
  rest: { label: "Ngày nghỉ, nghỉ bù", tone: "neutral" },
  sick: { label: "Nghỉ ốm", tone: "warning" },
  unpaid: { label: "Nghỉ không lương", tone: "serious" },
  absent: { label: "Vắng không phép", tone: "critical" },
};

export const OVERTIME_KIND: Record<OvertimeKind, string> = {
  normal: "Ngày thường",
  rest_day: "Ngày nghỉ tuần",
  holiday: "Ngày lễ",
};

export type Employee = {
  id: string;
  code: string;
  full_name: string;
  department_id: string;
  department: string;
  /** The area of the department (FR-F29). */
  book: FinanceBook;
  job_title: string | null;
  phone: string | null;
  start_date: string;
  /** The last day at work; null while employed. */
  end_date: string | null;
  usual_day_off: number | null;
};

export type AttendanceCode = {
  id: string;
  code: string;
  name: string;
  category: AttendanceCategory;
  work_days: number;
  /** Days that are paid, work included. */
  paid_days: number;
  sort_order: number;
  is_active: boolean;
};

export type Holiday = { id: string; day: string; name: string };

/** What is recorded for one person on one day. */
export type DayValue = {
  code_id: string;
  overtime_minutes: number;
  overtime_kind: OvertimeKind | null;
  /** "07:30" */
  time_in: string | null;
  /** Earlier than `time_in`: on the next day. */
  time_out: string | null;
  note: string | null;
};
export type SavedDay = DayValue & { version: number };

/** By day of the month, 1 to 31. No entry: not marked yet. */
export type PersonDays = Record<number, SavedDay>;

export type AttendanceMonth = {
  closed_at: string | null;
  closed_by_name: string | null;
  reopened_at: string | null;
  reopen_reason: string | null;
  /** By employee. */
  days: Record<string, PersonDays>;
};

/** How pay is worked out (FR-H11). They hold from a month on. */
export type PayrollRules = {
  /** "2026-11-01" */
  from_month: string;
  /** Days off per month; the employee chooses which. */
  days_off: number;
  /** They are paid, and those not taken are left for the next month. Missing in old copies: no. */
  days_off_paid?: boolean;
  hours_per_day: number;
  /** Overtime pay per hour = hourly pay times this. */
  ot_normal: number;
  ot_rest_day: number;
  ot_holiday: number;
};

/** What a person is paid from a month on: a salary for the month or a wage for a day. */
export type PersonPay = {
  salary: number | null;
  /** For each day worked (FR-H18). Missing in old copies. */
  daily_wage?: number | null;
  /** Works one session a day (FR-H19): `daily_wage` is the amount for a session. */
  half_day?: boolean;
  /** Days off a month if not those of the rules; sessions for `half_day`. */
  days_off: number | null;
  from_month: string;
};

export type PayrollTerms = {
  /** Null until the manager has set them: the app does not guess. */
  rules: PayrollRules | null;
  /** By employee. No entry: the pay is not known yet. */
  pay: Record<string, PersonPay>;
  /** Days off left from the month before ("nghỉ bù", FR-H17), by employee; none is 0. */
  carried?: Record<string, number>;
};

/** Everything the screens need to show and mark a month. */
export type AttendanceSheet = AttendanceMonth & {
  /** "2026-12" */
  month: string;
  today: string;
  /** Who worked here in this month; as they were at closing for a closed one. */
  people: Employee[];
  codes: AttendanceCode[];
  holidays: Holiday[];
  /** Of a closed month: as they were at closing. */
  payroll: PayrollTerms;
};

export type EmployeeStatus = "working" | "coming" | "left";
export const EMPLOYEE_STATUS: Record<EmployeeStatus, Labelled> = {
  working: { label: "Đang làm", tone: "good" },
  coming: { label: "Chưa vào làm", tone: "info" },
  left: { label: "Đã nghỉ việc", tone: "neutral" },
};

export function employeeStatus(
  person: Pick<Employee, "start_date" | "end_date">,
  today: string,
): EmployeeStatus {
  if (person.start_date > today) return "coming";
  return person.end_date !== null && person.end_date < today
    ? "left"
    : "working";
}

/** Who is here today, for the overview (FR-H10). */
export type TodaySummary = {
  employed: number;
  /** Marked people by what they do today. */
  counts: Partial<Record<AttendanceCategory, number>>;
  marked: number;
  /** Not marked and not on their usual day off. */
  expected: number;
};
