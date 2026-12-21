import { financeErrorMessage } from "@/lib/finance/errors";
import { isMissingSchema } from "@/lib/staff";

type DbError = Parameters<typeof financeErrorMessage>[0];

export const INVENTORY_SETUP_MESSAGE =
  "Database chưa có bảng kho: hãy chạy migration inventory (npm run db:push). Xem docs/deployment.md.";

export const INVENTORY_NO_PERMISSION =
  "Bạn không có quyền thực hiện thao tác này. Chỉ quản lý được sửa danh mục và lập phiếu kho.";

/** Constraints and unique indexes of the inventory tables, in words. */
const CONSTRAINTS: Record<string, string> = {
  items_name_key: "Đã có mặt hàng cùng tên.",
  items_sku_key: "Mã hàng này đã được dùng.",
  items_units_valid: "Đơn vị mua bị trùng hoặc thiếu số quy đổi.",
  suppliers_name_key: "Đã có nhà cung cấp cùng tên.",
  warehouses_name_key: "Đã có kho cùng tên.",
  item_categories_name_key: "Đã có nhóm hàng cùng tên.",
  stock_documents_transfer: "Kho nhận phải khác kho xuất.",
  stock_documents_use_needs_department: "Chọn bộ phận nhận hàng.",
  stock_documents_other_needs_note: "Ghi rõ lý do.",
};

/** A database error from an inventory write, as a sentence for the person. */
export function inventoryErrorMessage(error: DbError): string {
  if (error?.code === "23505" || error?.code === "23514") {
    const known = Object.keys(CONSTRAINTS).find((name) =>
      error.message?.includes(name),
    );
    if (known) return CONSTRAINTS[known];
  }
  if (error?.code === "23503") {
    return "Đã có dữ liệu dùng mục này nên không xóa được.";
  }
  if (error && isMissingSchema(error)) return INVENTORY_SETUP_MESSAGE;
  if (error?.message?.includes("row-level security")) {
    return INVENTORY_NO_PERMISSION;
  }
  return financeErrorMessage(error);
}
