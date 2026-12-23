import { daysBetween } from "@/lib/finance/range";

/** Rows of one day, in the order of the list (FR-F23). */
export type DayRows<T> = { date: string; rows: T[] };

/** Puts the rows of each day together, the latest day first. */
export function groupByDay<T>(
  rows: T[],
  dateOf: (row: T) => string,
): DayRows<T>[] {
  const days = new Map<string, T[]>();
  for (const row of rows) {
    const date = dateOf(row);
    const day = days.get(date);
    if (day) day.push(row);
    else days.set(date, [row]);
  }
  return [...days]
    .map(([date, list]) => ({ date, rows: list }))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

/**
 * The days to draw when only the first `limit` rows are (NFR-08): folded days show
 * their heading only, and nothing follows the row where the limit is reached.
 */
export function cutDays<T>(
  days: DayRows<T>[],
  isOpen: (date: string) => boolean,
  limit: number,
): Array<DayRows<T> & { open: boolean; shown: T[] }> {
  let left = limit;
  const drawn = [];
  for (const day of days) {
    const open = isOpen(day.date);
    if (open && left <= 0) break;
    const shown = open ? day.rows.slice(0, left) : [];
    left -= shown.length;
    drawn.push({ ...day, open, shown });
    if (open && shown.length < day.rows.length) break;
  }
  return drawn;
}

export type DayFacts = {
  /** Null when today is outside the period. */
  today: number | null;
  /** Per day that has gone by, days with nothing included. */
  average: number;
  best: { date: string; amount: number } | null;
};

/** What a list says about its days: today, an average day and the best one. */
export function dayFacts(
  rows: { date: string; amount: number }[],
  period: { from: string; to: string },
  today: string,
): DayFacts {
  const last = today < period.to ? today : period.to;
  const days = last < period.from ? 0 : daysBetween(period.from, last);
  const amounts = new Map<string, number>();
  let sum = 0;
  for (const { date, amount } of rows) {
    // Dated ahead: not part of the days that have gone by.
    if (date > last) continue;
    sum += amount;
    amounts.set(date, (amounts.get(date) ?? 0) + amount);
  }
  let best: DayFacts["best"] = null;
  for (const [date, amount] of amounts) {
    if (!best || amount > best.amount) best = { date, amount };
  }
  return {
    today:
      today >= period.from && today <= period.to
        ? (amounts.get(today) ?? 0)
        : null,
    average: days > 0 ? sum / days : 0,
    best,
  };
}
