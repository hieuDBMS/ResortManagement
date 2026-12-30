import { putOnDrive } from "@/lib/drive/upload-client";
import type { ScanBatchState } from "@/lib/finance/scan";

/** Longest wait for one request, upload included (FR-F20). */
export const SCAN_WAIT_MS = 55_000;

/** For the address on Drive, and for the photos on their way there. */
const START_WAIT_MS = 8_000;
const UPLOAD_WAIT_MS = 20_000;

/** An address asked for in advance is used within this time. */
const KEEP_MS = 10 * 60_000;

/** After a failure over Drive, photos go through our server for so long. */
const AVOID_MS = 2 * 60_000;

/** The server's answer when it does not find the photos on Drive (FR-F28). */
export const NOT_ON_DRIVE = 409;

export const SCAN_NOT_SENT = "Không gửi được ảnh. Kiểm tra mạng rồi thử lại.";
const SCAN_TOO_SLOW =
  "Đọc hóa đơn quá lâu nên đã dừng. Kiểm tra mạng rồi thử lại, hoặc nhập tay.";
const SCAN_SERVER_ERROR =
  "Máy chủ gặp lỗi khi đọc hóa đơn. Thử lại hoặc nhập tay.";
const SCAN_SIGNED_OUT =
  "Phiên đăng nhập đã hết. Tải lại trang và đăng nhập lại.";

const json = (body: unknown) => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/** Addresses on Drive for that many photos; fewer when there are none. */
async function askAddresses(count: number): Promise<string[]> {
  try {
    const response = await fetch("/finance/scan/start", {
      ...json({ count }),
      signal: AbortSignal.timeout(START_WAIT_MS),
    });
    if (!response.ok || response.redirected) return [];
    const { uploads } = (await response.json()) as { uploads?: string[] };
    return uploads ?? [];
  } catch {
    return [];
  }
}

let early: { asked: number; uploads: Promise<string[]> } | undefined;
let avoidUntil = 0;

/**
 * Called when somebody opens the camera or the list of photos: the address for the photo is
 * then there before the photo is (FR-F28). It leaves nothing on Drive when it is not used.
 */
export function prepareScan() {
  if (Date.now() < avoidUntil) return;
  if (early && Date.now() - early.asked < KEEP_MS) return;
  early = { asked: Date.now(), uploads: askAddresses(1) };
}

async function addressesFor(count: number): Promise<string[]> {
  const ready = early;
  early = undefined; // an address takes one file, once
  const fresh = ready && Date.now() - ready.asked < KEEP_MS;
  const uploads = fresh ? await ready.uploads : [];
  // Drive gave none a moment ago: asking again only costs time.
  if (uploads.length >= count || (fresh && uploads.length === 0)) {
    return uploads;
  }
  return [...uploads, ...(await askAddresses(count - uploads.length))];
}

/**
 * Puts the photos on Drive, unchanged: from the resort that takes two seconds, and our
 * server many times as long (ADR 0028). Nothing when that does not work.
 */
async function overDrive(files: File[]) {
  if (files.length === 0 || Date.now() < avoidUntil) return undefined;
  const uploads = await addressesFor(files.length);
  if (uploads.length >= files.length) {
    const ids = await Promise.all(
      files.map((file, i) =>
        putOnDrive(uploads[i], file, file.type, UPLOAD_WAIT_MS),
      ),
    );
    const sent = ids.flatMap((id, i) =>
      id ? [{ id, type: files[i].type }] : [],
    );
    if (sent.length === files.length) return sent;
  }
  avoidUntil = Date.now() + AVOID_MS;
}

/**
 * Sends photos to be read and always answers within SCAN_WAIT_MS: a wait
 * without an end looks like a broken app. Reading saves nothing, so giving up
 * and sending again is safe.
 */
export async function sendScan(formData: FormData): Promise<ScanBatchState> {
  const stop = (message: string) => ({ message, stop: true });
  const signal = AbortSignal.timeout(SCAN_WAIT_MS);
  try {
    const files = formData
      .getAll("file")
      .filter((file) => file instanceof File);
    const sent = await overDrive(files);
    let response = sent
      ? await fetch("/finance/scan", {
          ...json({
            kind: formData.get("kind"),
            book: formData.get("book"),
            files: sent,
          }),
          signal,
        })
      : undefined;
    if (response?.status === NOT_ON_DRIVE) response = undefined;
    response ??= await fetch("/finance/scan", {
      method: "POST",
      body: formData,
      signal,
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
