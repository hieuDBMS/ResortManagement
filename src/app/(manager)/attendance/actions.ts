"use server";

import { updateTag } from "next/cache";

import type { FormState } from "@/app/(manager)/finance/actions";
import type { SentChange } from "@/lib/attendance/draft";
import {
  ATTENDANCE_NO_PERMISSION,
  attendanceErrorMessage,
} from "@/lib/attendance/errors";
import {
  isMonth,
  parseEmployee,
  parseNewCode,
  readChanges,
} from "@/lib/attendance/forms";
import { parseRules, readSalaries } from "@/lib/attendance/payroll-forms";
import { managerClient } from "@/lib/auth";
import { ATTENDANCE_TAG } from "@/lib/cache";
import { requestIdOf } from "@/lib/finance/forms";
import { isIsoDate } from "@/lib/finance/period";

/**
 * Writes of attendance, for managers only. Days change only through the database
 * function save_attendance (ADR 0016).
 */

const NO_PERMISSION: FormState = { message: ATTENDANCE_NO_PERMISSION };
const NOT_FOUND: FormState = {
  message: "Không tìm thấy bản ghi. Tải lại trang rồi thử lại.",
};
const INVALID: FormState = {
  message: "Dữ liệu chấm công không hợp lệ. Tải lại trang rồi thử lại.",
};

export async function saveEmployee(formData: FormData): Promise<FormState> {
  const parsed = parseEmployee(formData);
  if (parsed.errors) return { errors: parsed.errors };
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const { id, ...values } = parsed.data;
  const requestId = requestIdOf(formData);
  const message = id
    ? `Đã lưu hồ sơ của ${values.full_name}.`
    : `Đã thêm ${values.full_name}.`;
  const query = supabase.from("employees");
  const { data, error } = await (
    id
      ? query.update(values).eq("id", id)
      : query.insert({ ...values, ...(requestId ? { id: requestId } : {}) })
  ).select("id");
  if (error) {
    // The form chose the id, so this is our own earlier save (ADR 0010).
    const again =
      !id &&
      requestId &&
      error.code === "23505" &&
      error.message.includes("employees_pkey");
    if (!again) return { message: attendanceErrorMessage(error) };
    updateTag(ATTENDANCE_TAG);
    return { ok: true, id: requestId, message };
  }
  if (data.length !== 1) return NOT_FOUND;
  updateTag(ATTENDANCE_TAG);
  return { ok: true, id: data[0].id, message };
}

/** Deletes an employee without attendance; others get a last day instead. */
export async function deleteEmployee(id: string): Promise<FormState> {
  return deleteRow(
    "employees",
    id,
    "Người này đã có ngày công nên không xóa được. Hãy sửa hồ sơ và ghi ngày làm cuối.",
  );
}

export async function deleteHoliday(id: string): Promise<FormState> {
  return deleteRow("holidays", id);
}

async function deleteRow(
  table: "employees" | "holidays",
  id: string,
  inUse?: string,
): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const { data, error } = await supabase
    .from(table)
    .delete()
    .eq("id", id)
    .select("id");
  if (error) {
    return {
      message:
        error.code === "23503" && inUse ? inUse : attendanceErrorMessage(error),
    };
  }
  updateTag(ATTENDANCE_TAG);
  return data.length === 1 ? { ok: true, message: "Đã xóa." } : NOT_FOUND;
}

export async function addHoliday(formData: FormData): Promise<FormState> {
  const day = String(formData.get("day") ?? "");
  const name = String(formData.get("holiday_name") ?? "")
    .trim()
    .slice(0, 100);
  const errors: Record<string, string> = {};
  if (!isIsoDate(day)) errors.day = "Chọn ngày.";
  if (!name) errors.holiday_name = "Nhập tên ngày lễ.";
  if (Object.keys(errors).length > 0) return { errors };
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const { error } = await supabase.from("holidays").insert({ day, name });
  if (error) return { message: attendanceErrorMessage(error) };
  updateTag(ATTENDANCE_TAG);
  return { ok: true, message: `Đã thêm ${name}.` };
}

export async function addCode(formData: FormData): Promise<FormState> {
  const parsed = parseNewCode(formData);
  if (parsed.errors) return { errors: parsed.errors };
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const { error } = await supabase
    .from("attendance_codes")
    .insert({ ...parsed.data, sort_order: 200 });
  if (error) return { message: attendanceErrorMessage(error) };
  updateTag(ATTENDANCE_TAG);
  return { ok: true, message: `Đã thêm ký hiệu ${parsed.data.code}.` };
}

/** Takes a symbol in or out of use; days that have it keep it. */
export async function setCodeInUse(
  id: string,
  inUse: boolean,
): Promise<FormState> {
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const { data, error } = await supabase
    .from("attendance_codes")
    .update({ is_active: inUse === true })
    .eq("id", id)
    .select("code");
  if (error) return { message: attendanceErrorMessage(error) };
  updateTag(ATTENDANCE_TAG);
  if (data.length !== 1) return NOT_FOUND;
  return {
    ok: true,
    message: inUse
      ? `Đã dùng lại ký hiệu ${data[0].code}.`
      : `Đã ẩn ký hiệu ${data[0].code}. Ngày công cũ giữ nguyên.`,
  };
}

/**
 * Saves marks of a month, all or none (FR-H04). When somebody else changed one of
 * the days, nothing is saved and the screen gets the days of now to compare.
 */
export async function saveMarks(
  month: string,
  input: SentChange[],
): Promise<FormState> {
  if (!isMonth(month)) return INVALID;
  const changes = readChanges(month, input);
  if (!changes) return INVALID;
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const { data, error } = await supabase.rpc("save_attendance", {
    p_month: `${month}-01`,
    p_changes: changes,
  });
  if (error) {
    // The month was closed, or an employee changed: show how it is now.
    if (error.code === "P0001") updateTag(ATTENDANCE_TAG);
    return { message: attendanceErrorMessage(error) };
  }
  updateTag(ATTENDANCE_TAG);
  const { conflicts } = data as { conflicts?: number };
  if (conflicts) {
    return {
      message: `Chưa lưu: người khác vừa sửa ${conflicts} ô bạn đang sửa. Chọn giữ bản nào rồi lưu lại.`,
    };
  }
  return { ok: true, message: `Đã lưu ${changes.length} ngày công.` };
}

export async function closeMonth(month: string): Promise<FormState> {
  if (!isMonth(month)) return INVALID;
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const { error } = await supabase.rpc("close_attendance", {
    p_month: `${month}-01`,
  });
  updateTag(ATTENDANCE_TAG);
  if (error) return { message: attendanceErrorMessage(error) };
  return { ok: true, message: "Đã chốt công." };
}

export async function reopenMonth(
  month: string,
  reason: string,
): Promise<FormState> {
  if (!isMonth(month)) return INVALID;
  const words = String(reason ?? "").trim();
  if (!words) return { message: "Ghi lý do mở lại." };
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const { error } = await supabase.rpc("reopen_attendance", {
    p_month: `${month}-01`,
    p_reason: words,
  });
  if (error) return { message: attendanceErrorMessage(error) };
  updateTag(ATTENDANCE_TAG);
  return { ok: true, message: "Đã mở lại tháng để sửa." };
}

/**
 * How pay is worked out from a month on (FR-H11). Months that are closed keep the
 * rules of their closing. Saving twice changes nothing more.
 */
export async function saveRules(formData: FormData): Promise<FormState> {
  const parsed = parseRules(formData);
  if (parsed.errors) return { errors: parsed.errors };
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const { error } = await supabase
    .from("payroll_rules")
    .upsert(parsed.data, { onConflict: "from_month" });
  if (error) return { message: attendanceErrorMessage(error) };
  updateTag(ATTENDANCE_TAG);
  return { ok: true, message: "Đã lưu quy tắc tính lương." };
}

/** Salaries from a month on (FR-H12), in one statement: all of them or none. */
export async function saveSalaries(
  month: string,
  input: unknown,
): Promise<FormState> {
  const rows = readSalaries(input);
  if (!isMonth(month) || !rows) {
    return { message: "Mức lương không hợp lệ. Kiểm tra lại rồi lưu." };
  }
  const supabase = await managerClient();
  if (!supabase) return NO_PERMISSION;
  const { error } = await supabase.from("employee_pay").upsert(
    rows.map((row) => ({ ...row, from_month: `${month}-01` })),
    { onConflict: "employee_id,from_month" },
  );
  if (error) return { message: attendanceErrorMessage(error) };
  updateTag(ATTENDANCE_TAG);
  return { ok: true, message: `Đã lưu lương của ${rows.length} người.` };
}
