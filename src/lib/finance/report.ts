import type { BarDatum } from "@/components/charts/bar-list";
import type { ColumnDatum } from "@/components/charts/column-chart";
import type { Period } from "@/lib/finance/period";
import type { FinanceEntry } from "@/lib/finance/types";

/**
 * Pure aggregation over finance_entries. Every finance number on screen
 * (lists, report, dashboard, account cards) is computed here from the same
 * rows, so two screens can never disagree.
 */

export type Totals = { income: number; expense: number; net: number };

export function totals(entries: FinanceEntry[]): Totals {
  let income = 0;
  let expense = 0;
  for (const entry of entries) {
    if (entry.kind === "income") income += entry.amount;
    else expense += entry.amount;
  }
  return { income, expense, net: income - expense };
}

export function inRange(
  entries: FinanceEntry[],
  from: string,
  to: string,
): FinanceEntry[] {
  return entries.filter((e) => e.entry_date >= from && e.entry_date <= to);
}

/** Sums one kind of entry by a label, largest first. */
export function sumBy<T extends Pick<FinanceEntry, "kind" | "amount">>(
  entries: T[],
  kind: FinanceEntry["kind"],
  label: (entry: T) => string | null,
  fallback = "Khác",
): BarDatum[] {
  const sums = new Map<string, number>();
  for (const entry of entries) {
    if (entry.kind !== kind) continue;
    const key = label(entry) || fallback;
    sums.set(key, (sums.get(key) ?? 0) + entry.amount);
  }
  return [...sums]
    .map(([name, value]) => ({ label: name, value }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

/** Income and expense per day of the month: values [income, expense]. */
export function dailySeries(
  entries: FinanceEntry[],
  period: Period,
): ColumnDatum[] {
  const days = Array.from({ length: period.days }, (_, i) => ({
    label: `${i + 1}/${Number(period.key.slice(5))}`,
    values: [0, 0],
  }));
  for (const entry of inRange(entries, period.from, period.to)) {
    const day = Number(entry.entry_date.slice(8, 10)) - 1;
    days[day].values[entry.kind === "income" ? 0 : 1] += entry.amount;
  }
  return days;
}

/** Income and expense per month: values [income, expense]. */
export function monthlySeries(
  entries: FinanceEntry[],
  months: Period[],
): ColumnDatum[] {
  return months.map((month) => {
    const t = totals(inRange(entries, month.from, month.to));
    return { label: month.short, values: [t.income, t.expense] };
  });
}

/**
 * The same days of the previous month, to compare month-to-date figures
 * fairly: 1–17 December against 1–17 November (capped at the month's end).
 */
export function sameDaysOf(previous: Period, upToDay: number): Period {
  const day = Math.min(upToDay, previous.days);
  return { ...previous, to: `${previous.key}-${String(day).padStart(2, "0")}` };
}

/** Income and expense per money account. */
export function byAccount(
  entries: FinanceEntry[],
): Map<string, { in: number; out: number }> {
  const map = new Map<string, { in: number; out: number }>();
  for (const entry of entries) {
    const row = map.get(entry.account_id) ?? { in: 0, out: 0 };
    if (entry.kind === "income") row.in += entry.amount;
    else row.out += entry.amount;
    map.set(entry.account_id, row);
  }
  return map;
}

/** Days between two "YYYY-MM-DD" dates (b − a). */
function daysBetween(a: string, b: string): number {
  return Math.round(
    (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000,
  );
}

export const AGING_BUCKETS = [
  { label: "0–7 ngày", max: 7 },
  { label: "8–30 ngày", max: 30 },
  { label: "31–60 ngày", max: 60 },
  { label: "Trên 60 ngày", max: Infinity },
] as const;

/**
 * Money still to collect, by how long ago the invoice was issued. Every
 * bucket is listed, even when empty, so the chart keeps its shape.
 */
export function receivableAging(
  invoices: Array<{ issued_on: string; total: number; paid: number }>,
  today: string,
): BarDatum[] {
  const sums = AGING_BUCKETS.map((bucket) => ({
    label: bucket.label,
    value: 0,
  }));
  for (const invoice of invoices) {
    const due = invoice.total - invoice.paid;
    if (due <= 0) continue;
    const age = Math.max(0, daysBetween(invoice.issued_on, today));
    const index = AGING_BUCKETS.findIndex((bucket) => age <= bucket.max);
    sums[index].value += due;
  }
  return sums;
}
