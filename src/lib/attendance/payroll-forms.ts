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

type RuleField = Exclude<keyof PayrollRules, "from_month">;
const RULE_FIELDS: Array<[RuleField, min: number, max: number, dec: number]> = [
  ["days_off", 0, 31, 1],
  ["hours_per_day", 1, 24, 1],
  ["ot_normal", 0, 10, 2],
  ["ot_rest_day", 0, 10, 2],
  ["ot_holiday", 0, 10, 2],
  ["unused_day_off_rate", 0, 10, 2],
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
  return Object.keys(errors).length > 0 ? { errors } : { data };
}

export type SalaryChange = {
  employee_id: string;
  monthly_salary: number;
  /** Null: as many days off as the rules give. */
  days_off: number | null;
};
export const MAX_SALARY = 1_000_000_000;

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
    const salary = raw?.monthly_salary;
    const days_off = raw?.days_off ?? null;
    if (
      !raw ||
      !isUuid(raw.employee_id) ||
      seen.has(raw.employee_id) ||
      typeof salary !== "number" ||
      !Number.isSafeInteger(salary) ||
      salary < 0 ||
      salary > MAX_SALARY ||
      (days_off !== null && !isDaysOff(days_off))
    ) {
      return null;
    }
    seen.add(raw.employee_id);
    rows.push({
      employee_id: raw.employee_id,
      monthly_salary: salary,
      days_off,
    });
  }
  return rows;
}
