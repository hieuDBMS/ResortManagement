import { financeErrorMessage } from "@/lib/finance/errors";
import { isMissingSchema } from "@/lib/staff";

export const FISH_SETUP_MESSAGE =
  "Database chưa có bảng sổ cân cá: hãy chạy migration fish_weighing (npm run db:push). Xem docs/deployment.md.";

/** A database error from the weighing book, as a sentence for the person. */
export function fishErrorMessage(
  error: Parameters<typeof financeErrorMessage>[0],
): string {
  // PGRST202: the API does not know the function yet.
  if (error && (isMissingSchema(error) || error.code === "PGRST202")) {
    return FISH_SETUP_MESSAGE;
  }
  if (
    error?.code === "42501" &&
    /permission denied/i.test(error.message ?? "")
  ) {
    return "Bạn không có quyền xem sổ cân cá.";
  }
  if (error?.code === "23514") {
    return "Có số liệu không hợp lệ (số kg, đơn giá hoặc tỉ lệ), nên chưa ghi được.";
  }
  return financeErrorMessage(error);
}
