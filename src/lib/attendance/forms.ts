import type { SentChange } from "@/lib/attendance/draft";
import {
  CATEGORY,
  type AttendanceCategory,
  type Employee,
} from "@/lib/attendance/types";
import { isIsoDate } from "@/lib/finance/period";

/** Checks of the attendance forms; the database checks the rules again. */

type Parsed<T> =
  | { data: T; errors?: undefined }
  | { data?: undefined; errors: Record<string, string> };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string =>
  typeof value === "string" && UUID.test(value);
export const isMonth = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

export type EmployeeValues = Omit<Employee, "id" | "department" | "book">;

export function parseEmployee(
  formData: FormData,
): Parsed<EmployeeValues & { id: string | null }> {
  const read = (name: string) => String(formData.get(name) ?? "").trim();
  const errors: Record<string, string> = {};
  const id = read("id") || null;
  const full_name = read("full_name").replace(/\s+/g, " ").slice(0, 200);
  const department_id = read("department_id");
  const start_date = read("start_date");
  const end_date = read("end_date") || null;
  const dayOff = read("usual_day_off");
  if (id && !isUuid(id)) errors.full_name = "Tải lại trang rồi thử lại.";
  if (!full_name) errors.full_name = "Nhập họ tên.";
  if (!isUuid(department_id)) errors.department_id = "Chọn bộ phận.";
  if (!isIsoDate(start_date)) errors.start_date = "Chọn ngày vào làm.";
  if (end_date !== null && !isIsoDate(end_date)) {
    errors.end_date = "Ngày không đúng.";
  } else if (end_date !== null && !errors.start_date && end_date < start_date) {
    errors.end_date = "Phải từ ngày vào làm trở đi.";
  }
  if (Object.keys(errors).length > 0) return { errors };
  return {
    data: {
      id,
      code: read("code").slice(0, 20),
      full_name,
      department_id,
      job_title: read("job_title").slice(0, 100) || null,
      phone: read("phone").slice(0, 30) || null,
      start_date,
      end_date,
      usual_day_off: /^[0-6]$/.test(dayOff) ? Number(dayOff) : null,
    },
  };
}

export type NewCode = {
  code: string;
  name: string;
  category: AttendanceCategory;
  work_days: number;
  paid_days: number;
};

const PARTS = ["0", "0.5", "1"];

export function parseNewCode(formData: FormData): Parsed<NewCode> {
  const read = (name: string) => String(formData.get(name) ?? "").trim();
  const errors: Record<string, string> = {};
  const code = read("code").normalize("NFC").toUpperCase();
  const name = read("name").slice(0, 60);
  const category = read("category") as AttendanceCategory;
  const work_days = read("work_days") || "0";
  const paid_days = read("paid_days") || "0";
  if (!/^[^\s+]{1,6}$/.test(code)) {
    errors.code = "Từ 1 đến 6 ký tự, không có dấu cách hay dấu +.";
  }
  if (!name) errors.name = "Nhập ý nghĩa.";
  if (!Object.hasOwn(CATEGORY, category)) errors.category = "Chọn nhóm.";
  if (!PARTS.includes(work_days)) errors.work_days = "Chọn số công.";
  else if ((category === "work") !== Number(work_days) > 0) {
    errors.work_days =
      category === "work"
        ? "Ký hiệu đi làm phải có công."
        : "Ngày nghỉ thì số công là 0.";
  }
  if (!PARTS.includes(paid_days))
    errors.paid_days = "Chọn số ngày hưởng lương.";
  else if (Number(paid_days) < Number(work_days)) {
    errors.paid_days = "Không thể ít hơn số công.";
  }
  if (Object.keys(errors).length > 0) return { errors };
  return {
    data: {
      code,
      name,
      category,
      work_days: Number(work_days),
      paid_days: Number(paid_days),
    },
  };
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const isTime = (value: unknown) =>
  value === null || value === undefined || TIME.test(String(value));
const KINDS: unknown[] = ["normal", "rest_day", "holiday"];

/** The changes of a month as the browser sent them; null when they are not valid. */
export function readChanges(
  month: string,
  input: unknown,
): SentChange[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > 10_000) {
    return null;
  }
  const changes: SentChange[] = [];
  const seen = new Set<string>();
  for (const raw of input as Array<Partial<SentChange> | null>) {
    if (
      !raw ||
      !isUuid(raw.employee_id) ||
      typeof raw.work_date !== "string" ||
      !isIsoDate(raw.work_date) ||
      !raw.work_date.startsWith(`${month}-`) ||
      !Number.isSafeInteger(raw.version)
    ) {
      return null;
    }
    const key = `${raw.employee_id}|${raw.work_date}`;
    if (seen.has(key)) return null;
    seen.add(key);
    const where = {
      employee_id: raw.employee_id,
      work_date: raw.work_date,
      version: raw.version!,
    };
    if (raw.code_id === null) {
      changes.push({ ...where, code_id: null });
      continue;
    }
    const minutes = raw.overtime_minutes ?? 0;
    if (
      !isUuid(raw.code_id) ||
      !Number.isSafeInteger(minutes) ||
      minutes < 0 ||
      minutes > 1440 ||
      minutes > 0 !== KINDS.includes(raw.overtime_kind) ||
      !isTime(raw.time_in) ||
      !isTime(raw.time_out)
    ) {
      return null;
    }
    changes.push({
      ...where,
      code_id: raw.code_id,
      overtime_minutes: minutes,
      overtime_kind: raw.overtime_kind ?? null,
      time_in: raw.time_in ?? null,
      time_out: raw.time_out ?? null,
      note:
        String(raw.note ?? "")
          .trim()
          .slice(0, 500) || null,
    });
  }
  return changes;
}
