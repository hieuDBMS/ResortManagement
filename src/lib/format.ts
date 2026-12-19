/**
 * Formatting helpers for the Vietnamese UI. Money is integer VND.
 */

const vndFormatter = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("vi-VN", {
  maximumFractionDigits: 3,
});

const oneDecimal = new Intl.NumberFormat("vi-VN", {
  maximumFractionDigits: 1,
});

/** 1250000 → "1.250.000 ₫" */
export function formatVND(amount: number): string {
  return vndFormatter.format(amount);
}

/**
 * Money typed by a person: "1.250.000", "1 250 000 ₫" or "1250000" → 1250000.
 * Returns null for anything that is not a whole, non-negative VND amount; a
 * comma is the decimal mark in vi-VN, and VND has no decimals, so "1,5" is refused.
 */
export function parseVND(input: string): number | null {
  const digits = input.replace(/[\s.₫đ]|VND/gi, "");
  if (!/^\d+$/.test(digits)) return null;
  const value = Number(digits);
  return Number.isSafeInteger(value) ? value : null;
}

/** Thousands separators while typing: "1250000" → "1.250.000". */
export function groupDigits(digits: string): string {
  return digits.replace(/\D/g, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Short money for tiles and axes: 1250000 → "1,3 tr", 2400000000 → "2,4 tỷ". */
export function formatCompactVND(amount: number): string {
  const sign = amount < 0 ? "−" : "";
  const abs = Math.abs(amount);
  if (abs >= 1_000_000_000) return `${sign}${oneDecimal.format(abs / 1e9)} tỷ`;
  if (abs >= 1_000_000) return `${sign}${oneDecimal.format(abs / 1e6)} tr`;
  if (abs >= 1_000) return `${sign}${oneDecimal.format(abs / 1e3)} k`;
  return `${sign}${abs}`;
}

/** Money in millions for narrow tables: 401090000 → "401,1", 0 → "–". */
export function formatMillions(amount: number): string {
  if (amount === 0) return "–";
  const abs = Math.abs(amount);
  // Never "0" for something that is there.
  const text = abs < 50_000 ? "<0,1" : oneDecimal.format(abs / 1e6);
  return amount < 0 ? `−${text}` : text;
}

/** Quantities: 1234.5 → "1.234,5" */
export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

/** 0.734 → "73,4%" */
export function formatPercent(ratio: number): string {
  return `${oneDecimal.format(ratio * 100)}%`;
}

/** Signed change between two values as a ratio, or null when there is no base. */
export function percentChange(
  current: number,
  previous: number,
): number | null {
  if (previous === 0) return null;
  return (current - previous) / Math.abs(previous);
}

/** "2026-12-17" or an ISO timestamp → "17/12/2026". */
export function formatDate(value: string): string {
  const [year, month, day] = value.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

const dateTimeFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** ISO timestamp → "17/12/2026 14:30" in the resort's time zone. */
export function formatDateTime(value: string): string {
  const parts = Object.fromEntries(
    dateTimeFormatter
      .formatToParts(new Date(value))
      .map((part) => [part.type, part.value]),
  );
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}

/** Number of nights between two "YYYY-MM-DD" dates. */
export function nightsBetween(checkIn: string, checkOut: string): number {
  const ms =
    Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/** Price of one item; keeps up to two decimals: "31.666,67 ₫". */
export const formatUnitPrice = (amount: number): string =>
  `${amount.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} ₫`;
