import { financeErrorMessage } from "@/lib/finance/errors";
import { isMissingSchema } from "@/lib/staff";

type DbError = Parameters<typeof financeErrorMessage>[0];

export const ATTENDANCE_SETUP_MESSAGE =
  "Database chưa có bảng chấm công: hãy chạy migration attendance và payroll (npm run db:push). Xem docs/deployment.md.";

export const ATTENDANCE_NO_PERMISSION =
  "Bạn không có quyền thực hiện thao tác này. Chỉ quản lý được chấm công và sửa hồ sơ nhân viên.";

const CONSTRAINTS: Record<string, string> = {
  employees_code_key: "Mã nhân viên này đã được dùng.",
  employees_dates_in_order: "Ngày nghỉ việc phải từ ngày vào làm trở đi.",
  attendance_codes_code_key: "Đã có ký hiệu này.",
  holidays_day_key: "Ngày này đã có trong danh sách.",
};

/** A database error from attendance, as a sentence for the person. */
export function attendanceErrorMessage(error: DbError): string {
  const known = Object.keys(CONSTRAINTS).find((name) =>
    error?.message?.includes(name),
  );
  if (known) return CONSTRAINTS[known];
  if (error?.code === "23503") {
    return "Đã có ngày công dùng mục này nên không xóa được.";
  }
  if (error && isMissingSchema(error)) return ATTENDANCE_SETUP_MESSAGE;
  if (error?.message?.includes("row-level security")) {
    return ATTENDANCE_NO_PERMISSION;
  }
  return financeErrorMessage(error);
}
