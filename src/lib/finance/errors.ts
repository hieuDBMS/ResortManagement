import { isMissingSchema } from "@/lib/staff";
import { isUnanswered } from "@/lib/supabase/unanswered";

type DbError = {
  code?: string | null;
  message?: string | null;
  hint?: string | null;
} | null;

/** Check constraints of the finance tables and what they mean to a person. */
const CONSTRAINT_MESSAGES: Record<string, string> = {
  // Of both incomes and expenses.
  _items_match_amount:
    "Tổng các món không khớp số tiền. Tải lại trang rồi thử lại.",
  expenses_paid_needs_account: "Khoản đã chi phải chọn quỹ chi tiền.",
  expenses_rejected_needs_reason: "Từ chối cần có lý do.",
  expenses_void_needs_reason: "Hủy cần có lý do.",
};

export const NO_PERMISSION =
  "Bạn không có quyền thực hiện thao tác này. Chỉ quản lý được thêm, sửa, xóa chứng từ thu chi.";

/** The write may have gone through; doing it again is safe (ADR 0010). */
const NO_ANSWER =
  "Máy chủ dữ liệu không trả lời. Hãy thử lại; khoản đã lưu sẽ không bị ghi trùng.";

export const FINANCE_SETUP_MESSAGE =
  "Database chưa có bảng thu chi: hãy chạy migration finance_core (npm run db:push). Xem docs/deployment.md.";

export const FINANCE_UPDATE_MESSAGE =
  "Database chưa có bản cập nhật mới nhất: hãy chạy migration (npm run db:push). Xem docs/deployment.md.";

/**
 * Turns a Supabase / Postgres error from a finance write into a sentence
 * for the person. Business-rule errors raised by the database are already
 * in Vietnamese (errcode P0001) and are shown as they are.
 */
export function financeErrorMessage(error: DbError): string {
  if (!error) return "Không lưu được. Vui lòng thử lại.";
  if (isUnanswered(error)) return NO_ANSWER;
  if (isMissingSchema(error)) return FINANCE_SETUP_MESSAGE;
  // A column of a newer migration: unknown to Postgres or to the API.
  if (error.code === "42703" || error.code === "PGRST204") {
    return FINANCE_UPDATE_MESSAGE;
  }

  const message = error.message ?? "";
  if (error.code === "P0001" || error.code === "P0002") return message;
  const rls = message.includes("row-level security");
  // A permission error raised by our own functions carries its own sentence.
  if (error.code === "42501" && message && !rls) return message;
  if (error.code === "42501" || rls) return NO_PERMISSION;
  if (error.code === "23514") {
    const name = Object.keys(CONSTRAINT_MESSAGES).find((key) =>
      message.includes(key),
    );
    if (name) return CONSTRAINT_MESSAGES[name];
  }
  if (error.code === "23503") {
    return "Danh mục hoặc quỹ đã chọn không còn tồn tại. Tải lại trang rồi thử lại.";
  }
  return `Không lưu được: ${message || "lỗi không rõ"}.`;
}
