import type {
  AttendanceCategory,
  AttendanceCode,
  AttendanceSheet,
  Employee,
} from "@/lib/attendance/types";

/** Made-up employees and the symbols of the migration, for tests. */

export const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const CODES: Array<[string, string, AttendanceCategory, number, number]> = [
  ["X", "Đủ công", "work", 1, 1],
  ["X/2", "Nửa công", "work", 0.5, 0.5],
  ["P", "Nghỉ phép năm", "paid_leave", 0, 1],
  ["OFF", "Ngày nghỉ", "rest", 0, 0],
  ["X/P", "Nửa công, nửa phép", "work", 0.5, 1],
  ["L", "Nghỉ lễ", "holiday", 0, 1],
  ["O", "Nghỉ ốm", "sick", 0, 0],
  ["KP", "Vắng không phép", "absent", 0, 0],
];
export const codes: AttendanceCode[] = CODES.map(
  ([code, name, category, work_days, paid_days], i) => ({
    id: id(100 + i),
    code,
    name,
    category,
    work_days,
    paid_days,
    sort_order: i,
    is_active: true,
  }),
);
export const codeId = (symbol: string) =>
  codes.find((code) => code.code === symbol)!.id;

export const employee = (
  n: number,
  full_name: string,
  more: Partial<Employee> = {},
): Employee => ({
  id: id(n),
  code: `NV00${n}`,
  full_name,
  department_id: id(50),
  department: "Buồng phòng",
  book: "resort",
  job_title: null,
  phone: null,
  start_date: "2026-01-01",
  end_date: null,
  usual_day_off: null,
  ...more,
});

export const day = (symbol: string, version = 0, more = {}) => ({
  code_id: codeId(symbol),
  overtime_minutes: 0,
  overtime_kind: null,
  time_in: null,
  time_out: null,
  note: null,
  version,
  ...more,
});

/** December 2026; the 1st is a Tuesday, today is Monday the 21st. */
export const sheetOf = (
  more: Partial<AttendanceSheet> = {},
): AttendanceSheet => ({
  month: "2026-12",
  today: "2026-12-21",
  closed_at: null,
  closed_by_name: null,
  reopened_at: null,
  reopen_reason: null,
  people: [employee(1, "Lan"), employee(2, "Minh", { usual_day_off: 1 })],
  codes,
  holidays: [],
  days: {},
  payroll: { rules: null, pay: {} },
  ...more,
});
