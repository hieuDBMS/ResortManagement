import { financeErrorMessage } from "@/lib/finance/errors";
import { isMissingSchema } from "@/lib/staff";

export const PURCHASING_SETUP_MESSAGE =
  "Database chưa có bảng đề xuất mua hàng: hãy chạy migration purchase_requests (npm run db:push). Xem docs/deployment.md.";

export const PURCHASING_NO_PERMISSION =
  "Bạn không có quyền thực hiện thao tác này. Chỉ người lập hoặc quản lý được sửa, chỉ quản lý hoặc giám đốc được duyệt.";

/** A database error from a purchase request, as a sentence for the person. */
export function purchasingErrorMessage(
  error: Parameters<typeof financeErrorMessage>[0],
): string {
  if (error && isMissingSchema(error)) return PURCHASING_SETUP_MESSAGE;
  if (error?.message?.includes("row-level security")) {
    return PURCHASING_NO_PERMISSION;
  }
  if (error?.message?.includes("purchase_requests_rejected_needs_note")) {
    return "Ghi lý do từ chối.";
  }
  return financeErrorMessage(error);
}
