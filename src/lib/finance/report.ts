import type { BarDatum } from "@/components/charts/bar-list";
import type { ColumnDatum } from "@/components/charts/column-chart";
import type { Period } from "@/lib/finance/period";
import { addDays, daysBetween, type Bucket } from "@/lib/finance/range";
import type { FinanceEntry } from "@/lib/finance/types";

/**
 * Pure aggregation over finance_entries. Every finance number on screen
 * (lists, report, dashboard, account cards) is computed here from the same
 * rows, so two screens can never disagree.
 */

/** The two series of every income / expense chart, in the order of `values`. */
export const FINANCE_SERIES = [
  { name: "Thu", color: "var(--chart-1)" },
  { name: "Chi", color: "var(--chart-2)" },
];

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

/** Income and expense per column of the main chart: values [income, expense]. */
export function bucketSeries(
  entries: FinanceEntry[],
  buckets: Bucket[],
): ColumnDatum[] {
  return buckets.map(({ label, from, to }) => {
    const t = totals(inRange(entries, from, to));
    return { label, values: [t.income, t.expense] };
  });
}

/** Income minus expense added up day by day, one value per day. */
export function cumulativeNet(
  entries: FinanceEntry[],
  from: string,
  to: string,
): number[] {
  const perDay = new Map<string, number>();
  for (const e of entries) {
    const signed = e.kind === "income" ? e.amount : -e.amount;
    perDay.set(e.entry_date, (perDay.get(e.entry_date) ?? 0) + signed);
  }
  let sum = 0;
  return Array.from({ length: daysBetween(from, to) }, (_, i) => {
    sum += perDay.get(addDays(from, i)) ?? 0;
    return sum;
  });
}

/** Part of the income left after expenses, or null without income. */
export function margin(t: Totals): number | null {
  return t.income > 0 ? t.net / t.income : null;
}

/**
 * Buying assets is recorded as an expense but is not a running cost, so the
 * report also shows the difference without it. This is the name of the
 * seeded category; the extra line only appears when something is in it.
 */
export const CAPITAL_CATEGORY = "Đầu tư tài sản";

export function capitalSpending(entries: FinanceEntry[]): number {
  return entries
    .filter((e) => e.kind === "expense" && e.category === CAPITAL_CATEGORY)
    .reduce((sum, e) => sum + e.amount, 0);
}

/** The largest entries of one kind. */
export function topEntries(
  entries: FinanceEntry[],
  kind: FinanceEntry["kind"],
  count: number,
): FinanceEntry[] {
  return entries
    .filter((e) => e.kind === kind)
    .sort(
      (a, b) => b.amount - a.amount || b.entry_date.localeCompare(a.entry_date),
    )
    .slice(0, count);
}

/** What the screen shows of an entry behind a total. */
export type EntryLine = Pick<
  FinanceEntry,
  "id" | "number" | "entry_date" | "amount" | "description"
>;

export type BreakdownRow = {
  label: string;
  value: number;
  /** Part of the total of this kind, 0–1. */
  share: number;
  /** The days compared, on both sides; null without a comparison. */
  change: { current: number; previous: number } | null;
  /** How many entries make up `value`, and the largest of them. */
  count: number;
  top: EntryLine[];
};

const DRILL_DOWN_ROWS = 20;

/**
 * One kind of entry by a label, largest first, with the change of each label.
 * `sides` holds the days compared. A label that only occurs in `previous` is
 * kept with value 0: income that stopped matters too.
 */
export function breakdown(
  entries: FinanceEntry[],
  kind: FinanceEntry["kind"],
  label: (entry: FinanceEntry) => string | null,
  sides: { current: FinanceEntry[]; previous: FinanceEntry[] } | null,
): BreakdownRow[] {
  const name = (entry: FinanceEntry) => label(entry) || "Khác";
  const sums = (rows: FinanceEntry[]) =>
    new Map(sumBy(rows, kind, name).map((d) => [d.label, d.value]));
  const now = sums(entries);
  const current = sides ? sums(sides.current) : null;
  const previous = sides ? sums(sides.previous) : null;
  const total = [...now.values()].reduce((sum, value) => sum + value, 0);

  const groups = new Map<string, FinanceEntry[]>();
  for (const entry of entries) {
    if (entry.kind !== kind) continue;
    const group = groups.get(name(entry));
    if (group) group.push(entry);
    else groups.set(name(entry), [entry]);
  }

  const labels = new Set([...now.keys(), ...(previous?.keys() ?? [])]);
  return [...labels].map((key) => {
    const value = now.get(key) ?? 0;
    const group = groups.get(key) ?? [];
    return {
      label: key,
      value,
      share: total > 0 ? value / total : 0,
      change:
        current && previous
          ? {
              current: current.get(key) ?? 0,
              previous: previous.get(key) ?? 0,
            }
          : null,
      count: group.length,
      top: topEntries(group, kind, DRILL_DOWN_ROWS).map((e) => ({
        id: e.id,
        number: e.number,
        entry_date: e.entry_date,
        amount: e.amount,
        description: e.description,
      })),
    };
  });
}

export type MatrixRow = { label: string; values: number[]; total: number };
export type Matrix = {
  /** "T12/2026" */
  months: string[];
  income: MatrixRow[];
  expense: MatrixRow[];
  totals: { income: MatrixRow; expense: MatrixRow; net: MatrixRow };
  /** The difference before buying assets; null when none were bought. */
  beforeCapital: MatrixRow | null;
};

/** Categories × months, with totals that add up in both directions. */
export function monthMatrix(entries: FinanceEntry[], months: Period[]): Matrix {
  const perMonth = months.map((m) => inRange(entries, m.from, m.to));
  const row = (label: string, value: (rows: FinanceEntry[]) => number) => {
    const values = perMonth.map(value);
    return { label, values, total: values.reduce((sum, v) => sum + v, 0) };
  };
  const rows = (kind: FinanceEntry["kind"]) =>
    sumBy(perMonth.flat(), kind, (e) => e.category).map(({ label }) =>
      row(label, (list) =>
        list
          .filter((e) => e.kind === kind && e.category === label)
          .reduce((sum, e) => sum + e.amount, 0),
      ),
    );
  return {
    months: months.map((m) => `${m.short}/${m.key.slice(0, 4)}`),
    income: rows("income"),
    expense: rows("expense"),
    totals: {
      income: row("Tổng thu", (list) => totals(list).income),
      expense: row("Tổng chi", (list) => totals(list).expense),
      net: row("Chênh lệch thu − chi", (list) => totals(list).net),
    },
    beforeCapital: perMonth.some((list) => capitalSpending(list) > 0)
      ? row(
          "Chênh lệch trước đầu tư tài sản",
          (list) => totals(list).net + capitalSpending(list),
        )
      : null,
  };
}
