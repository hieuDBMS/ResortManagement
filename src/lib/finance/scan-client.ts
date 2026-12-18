import type { ScanBatchState } from "@/lib/finance/scan";

/** Longest wait for one request, upload included (FR-F20). */
export const SCAN_WAIT_MS = 55_000;

export const SCAN_NOT_SENT = "Không gửi được ảnh. Kiểm tra mạng rồi thử lại.";
const SCAN_TOO_SLOW =
  "Đọc hóa đơn quá lâu nên đã dừng. Kiểm tra mạng rồi thử lại, hoặc nhập tay.";
const SCAN_SERVER_ERROR =
  "Máy chủ gặp lỗi khi đọc hóa đơn. Thử lại hoặc nhập tay.";
const SCAN_SIGNED_OUT =
  "Phiên đăng nhập đã hết. Tải lại trang và đăng nhập lại.";

/**
 * Sends photos to be read and always answers within SCAN_WAIT_MS: a wait
 * without an end looks like a broken app. Reading saves nothing, so giving up
 * and sending again is safe.
 */
export async function sendScan(formData: FormData): Promise<ScanBatchState> {
  const stop = (message: string) => ({ message, stop: true });
  try {
    const response = await fetch("/finance/scan", {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(SCAN_WAIT_MS),
    });
    // The proxy sends a signed-out user to the sign-in page.
    if (response.redirected) return stop(SCAN_SIGNED_OUT);
    if (response.status === 504) return stop(SCAN_TOO_SLOW);
    if (!response.ok) return stop(SCAN_SERVER_ERROR);
    return (await response.json()) as ScanBatchState;
  } catch (error) {
    const name = (error as Partial<Error> | null)?.name;
    return stop(name === "TimeoutError" ? SCAN_TOO_SLOW : SCAN_NOT_SENT);
  }
}
