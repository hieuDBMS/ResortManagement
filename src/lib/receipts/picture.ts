/** What may be kept as the picture of a bill (FR-F26). */

export const RECEIPT_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/** A request on Vercel holds 4.5 MB; photos are made smaller in the browser first. */
export const RECEIPT_MAX_BYTES = 4 * 1024 * 1024;

const startsWith = (bytes: Uint8Array, text: string, at = 0) =>
  [...text].every((char, i) => bytes[at + i] === char.charCodeAt(0));

/** What a file really is, from its first bytes: its name and type can say anything. */
export function typeOfBytes(bytes: Uint8Array): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytes[0] === 0x89 && startsWith(bytes, "PNG\r\n", 1)) return "image/png";
  if (startsWith(bytes, "RIFF") && startsWith(bytes, "WEBP", 8)) {
    return "image/webp";
  }
  if (startsWith(bytes, "%PDF-")) return "application/pdf";
  return null;
}

/** "2026-12-24 Chi 1.250.000đ Nước đá, rau.jpg": found again on Drive without the app. */
export function pictureName(
  record: { date: string; kind: string; amount: number | null; text: string },
  type: string,
): string {
  const amount =
    record.amount === null
      ? null
      : `${String(record.amount).replace(/\B(?=(\d{3})+$)/g, ".")}đ`;
  const name = [record.date, record.kind, amount, record.text]
    .filter(Boolean)
    .join(" ")
    // Not allowed in file names on Windows, where Drive may copy them to.
    .replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ")
    .replace(/\s+/g, " ")
    .slice(0, 120)
    .replace(/[\s.]+$/, "");
  return `${name}.${RECEIPT_TYPES[type]}`;
}
