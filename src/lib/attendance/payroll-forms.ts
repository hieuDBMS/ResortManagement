import { isMonth, isUuid } from "@/lib/attendance/forms";
import type { PayrollRules } from "@/lib/attendance/types";

/** Checks of the payroll forms (FR-H11, FR-H12); the database checks the limits again. */

/** "1,5" → 1.5; null when it is not a number with at most `decimals` decimals. */
export function readDecimal(text: string, decimals = 2): number | null {
  const typed = text.trim().replace(",", ".");
  return new RegExp(`^\\d{1,3}(\\.\\d{1,${decimals}})?$`).test(typed)
    ? Number(typed)
    : null;
}

type RuleField = Exclude<keyof PayrollRules, "from_month" | "days_off_paid">;
const RULE_FIELDS: Array<[RuleField, min: number, max: number, dec: number]> = [
  ["days_off", 0, 31, 1],
  ["hours_per_day", 1, 24, 1],
  ["ot_normal", 0, 10, 2],
  ["ot_rest_day", 0, 10, 2],
  ["ot_holiday", 0, 10, 2],
];

export function parseRules(
  formData: FormData,
):
  | { data: PayrollRules; errors?: undefined }
  | { data?: undefined; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const month = formData.get("month");
  const data = { from_month: `${month}-01` } as PayrollRules;
  if (!isMonth(month)) errors.days_off = "Tải lại trang rồi thử lại.";
  for (const [name, min, max, decimals] of RULE_FIELDS) {
    const value = readDecimal(String(formData.get(name) ?? ""), decimals);
    if (value === null || value < min || value > max) {
      errors[name] ??= `Nhập số từ ${min} đến ${max}.`;
    } else data[name] = value;
  }
  const paid = formData.get("days_off_paid");
  if (paid === "yes" || paid === "no") data.days_off_paid = paid === "yes";
  else errors.days_off_paid = "Chọn có tính lương hay không.";
  return Object.keys(errors).length > 0 ? { errors } : { data };
}

export type SalaryChange = {
  employee_id: string;
  /** One of the two: for the month, or for each day or session worked (FR-H18, FR-H19). */
  monthly_salary: number | null;
  daily_wage: number | null;
  /** One session a day (FR-H19): the wage is for a session. */
  half_day: boolean;
  /** Null: as many days off as the rules give; with a daily wage none is paid (FR-H20). */
  days_off: number | null;
};
export const MAX_SALARY = 1_000_000_000;
/** Low enough to catch most monthly salaries typed as a day's pay. */
export const MAX_DAILY_WAGE = 10_000_000;

const isAmount = (value: unknown, max: number): value is number =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value >= 0 &&
  value <= max;

const isDaysOff = (value: unknown): value is number =>
  typeof value === "number" &&
  value >= 0 &&
  value <= 31 &&
  Number.isInteger(value * 10);

/** The salaries as the browser sent them; null when they are not valid. */
export function readSalaries(input: unknown): SalaryChange[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > 1000) {
    return null;
  }
  const seen = new Set<string>();
  const rows: SalaryChange[] = [];
  for (const raw of input as Array<Partial<SalaryChange> | null>) {
    const monthly_salary = raw?.monthly_salary ?? null;
    const daily_wage = raw?.daily_wage ?? null;
    // No paid days off beside a daily wage are the same as an empty field.
    const noneBesideWage = daily_wage !== null && raw?.days_off === 0;
    const days_off = noneBesideWage ? null : (raw?.days_off ?? null);
    const half_day = raw?.half_day ?? false;
    const amountIsRight =
      daily_wage === null
        ? half_day === false && isAmount(monthly_salary, MAX_SALARY)
        : monthly_salary === null && isAmount(daily_wage, MAX_DAILY_WAGE);
    if (
      !raw ||
      !isUuid(raw.employee_id) ||
      seen.has(raw.employee_id) ||
      !amountIsRight ||
      typeof half_day !== "boolean" ||
      (days_off !== null && !isDaysOff(days_off))
    ) {
      return null;
    }
    seen.add(raw.employee_id);
    rows.push({
      employee_id: raw.employee_id,
      monthly_salary,
      daily_wage,
      half_day,
      days_off,
    });
  }
  return rows;
}
