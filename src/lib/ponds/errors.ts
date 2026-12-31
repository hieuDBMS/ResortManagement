import { financeErrorMessage } from "@/lib/finance/errors";
import { isMissingSchema } from "@/lib/staff";

export const PONDS_SETUP_MESSAGE =
  "Database chưa có bảng nhật ký nuôi cá: hãy chạy migration fish_farming (npm run db:push). Xem docs/deployment.md.";
export const PONDS_NO_PERMISSION =
  "Bạn không có quyền ghi nhật ký nuôi cá. Chỉ quản lý ghi được.";

/** Constraints of the ponds and what they mean to a person. */
const MEANING: Record<string, string> = {
  fish_ponds_name_idx: "Đã có ao tên này.",
  fish_crops_open_idx:
    "Ao này đang có một vụ nuôi. Kết thúc vụ đó rồi mới bắt đầu vụ mới.",
  fish_crops_days_in_order: "Các ngày của vụ nuôi chưa đúng thứ tự.",
  fish_crops_pond_id_fkey:
    "Ao đã có vụ nuôi nên không xóa được. Hãy ngưng dùng ao này.",
  fish_entries_lot_id_key: "Đợt cân này đã thuộc một vụ nuôi.",
};

/** A database error from the ponds, as a sentence for the person. */
export function pondsErrorMessage(
  error: Parameters<typeof financeErrorMessage>[0],
): string {
  // PGRST202: the API does not know the function yet.
  if (error && (isMissingSchema(error) || error.code === "PGRST202")) {
    return PONDS_SETUP_MESSAGE;
  }
  const message = error?.message ?? "";
  if (error?.code === "42501") return PONDS_NO_PERMISSION;
  const known = Object.keys(MEANING).find((name) => message.includes(name));
  if (known) return MEANING[known];
  if (error?.code === "23514") {
    return "Có số liệu không hợp lệ nên chưa ghi được. Hãy xem lại các ô đã nhập.";
  }
  return financeErrorMessage(error);
}
