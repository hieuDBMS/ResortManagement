/**
 * Reporting periods. Finance screens show one calendar month, picked with
 * `?month=YYYY-MM`; dates are business dates in the resort's time zone.
 */

export type Period = {
  /** "2026-12" */
  key: string;
  /** First day, "2026-12-01". */
  from: string;
  /** Last day, "2026-12-31". */
  to: string;
  /** "Tháng 12/2026" */
  label: string;
  /** "T12" for chart axes. */
  short: string;
  days: number;
  prev: string;
  next: string;
};

const pad = (n: number) => String(n).padStart(2, "0");

const todayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today in the resort's time zone, "YYYY-MM-DD". */
export function todayInResort(now: Date = new Date()): string {
  return todayFormatter.format(now);
}

const hourFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ho_Chi_Minh",
  hour: "2-digit",
  hourCycle: "h23",
});

/** The hour in the resort's time zone, 0 to 23. */
export const hourInResort = (now: Date = new Date()): number =>
  Number(hourFormatter.format(now));

function shiftKey(key: string, months: number): string {
  const [year, month] = key.split("-").map(Number);
  const index = year * 12 + (month - 1) + months;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
}

/** The month for a key such as "2026-12". */
export function monthPeriod(key: string): Period {
  const [year, month] = key.split("-").map(Number);
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    key,
    from: `${key}-01`,
    to: `${key}-${pad(days)}`,
    label: `Tháng ${month}/${year}`,
    short: `T${month}`,
    days,
    prev: shiftKey(key, -1),
    next: shiftKey(key, 1),
  };
}

/**
 * Where to find a record that was saved with a date of another month: lists show the month
 * of now, so without this it looks as if it was never saved. Empty for this month.
 */
export function elsewhereNote(date: string, today: string): string {
  const month = date.slice(0, 7);
  if (month === today.slice(0, 7)) return "";
  const [year, number, day] = date.split("-");
  return `Ngày ${day}/${number}/${year}: xem ở danh sách ${monthPeriod(month).label.toLowerCase()}.`;
}

/** Reads `?month=`; anything invalid or missing means the month of `today`. */
export function parsePeriod(
  value: string | string[] | undefined,
  today: string,
): Period {
  const raw = Array.isArray(value) ? value[0] : value;
  const match = raw?.match(/^(\d{4})-(\d{2})$/);
  if (match && Number(match[2]) >= 1 && Number(match[2]) <= 12) {
    return monthPeriod(raw!);
  }
  return monthPeriod(today.slice(0, 7));
}

/** `count` months ending with `period`, oldest first. */
export function monthsEndingAt(period: Period, count: number): Period[] {
  return Array.from({ length: count }, (_, i) =>
    monthPeriod(shiftKey(period.key, i - count + 1)),
  );
}

/** True for a real calendar date written as "YYYY-MM-DD". */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/**
 * Date proposed for a new record on a month's screen: today when the month
 * is the current one, otherwise the month's last day (or first, for a future month).
 */
export function defaultDateFor(period: Period, today: string): string {
  if (today < period.from) return period.from;
  if (today > period.to) return period.to;
  return today;
}
