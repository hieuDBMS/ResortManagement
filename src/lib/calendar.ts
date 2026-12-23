/** Days of the week, and how lists and charts name a day. Dates are "YYYY-MM-DD". */

/** Index = Date.getUTCDay(): the week starts with Sunday there. */
export const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
export const WEEKDAY_NAMES = [
  "Chủ Nhật",
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
];

const time = (date: string) => Date.parse(`${date}T00:00:00Z`);

export const weekdayOf = (date: string) => new Date(time(date)).getUTCDay();

/** "2026-12-02" → "02/12" */
export const dayMonth = (date: string) =>
  `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/** "Hôm nay", "Hôm qua", or the day of the week. */
export function dayName(date: string, today: string): string {
  if (date === today) return "Hôm nay";
  if (time(today) - time(date) === 86_400_000) return "Hôm qua";
  return WEEKDAY_NAMES[weekdayOf(date)];
}
