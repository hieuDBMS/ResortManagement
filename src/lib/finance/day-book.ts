import type { ColumnDatum } from "@/components/charts/column-chart";
import { WEEKDAYS, weekdayOf } from "@/lib/calendar";
import type { LineItem } from "@/lib/finance/items";
import { addDays, daysBetween, monthsOf } from "@/lib/finance/range";
import type { ExpenseRow, FinanceEntry, SoldItems } from "@/lib/finance/types";
import type { Photos } from "@/lib/receipts/types";

/**
 * The day book of the finance report (FR-D09): what came in and went out on every
 * day, and what the days say together. Pure functions over finance_entries.
 */

export type DayTotal = {
  date: string;
  income: number;
  expense: number;
  count: number;
};

export const netOf = (day: DayTotal) => day.income - day.expense;

/** Every day from `from` to `to`, the quiet ones too, oldest first. */
export function dayTotals(
  entries: Pick<FinanceEntry, "entry_date" | "kind" | "amount">[],
  from: string,
  to: string,
): DayTotal[] {
  const days = Array.from({ length: daysBetween(from, to) }, (_, i) => ({
    date: addDays(from, i),
    income: 0,
    expense: 0,
    count: 0,
  }));
  const byDate = new Map(days.map((day) => [day.date, day]));
  for (const { entry_date, kind, amount } of entries) {
    const day = byDate.get(entry_date);
    if (!day) continue;
    day[kind] += amount;
    day.count += 1;
  }
  return days;
}

export type LedgerRow = DayTotal & {
  net: number;
  /** Income minus expenses from the first day of the period up to this one. */
  running: number;
};

/** The days with their running total, the latest first. */
export function ledgerRows(days: DayTotal[]): LedgerRow[] {
  let running = 0;
  return days
    .map((day) => {
      const net = netOf(day);
      running += net;
      return { ...day, net, running };
    })
    .reverse();
}

export type BookFacts = {
  days: number;
  /** Days that took in more than they paid out. */
  surplus: number;
  average: { income: number; expense: number };
  bestIncome: DayTotal | null;
  mostSpent: DayTotal | null;
};

export function bookFacts(days: DayTotal[]): BookFacts {
  const sum = (key: "income" | "expense") =>
    days.reduce((total, day) => total + day[key], 0);
  const highest = (key: "income" | "expense") => {
    const day = days.reduce<DayTotal | null>(
      (best, next) => (!best || next[key] > best[key] ? next : best),
      null,
    );
    return day && day[key] > 0 ? day : null;
  };
  const count = Math.max(1, days.length);
  return {
    days: days.length,
    surplus: days.filter((day) => netOf(day) > 0).length,
    average: { income: sum("income") / count, expense: sum("expense") / count },
    bestIncome: highest("income"),
    mostSpent: highest("expense"),
  };
}

/** Shorter periods hold too few of each weekday to say anything. */
const MIN_DAYS_PER_WEEKDAY_CHART = 14;
/** Monday first, as a week is read here. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];

/**
 * What an average Monday, Tuesday, ... takes in; null for a short period or one
 * without income. Expenses are left out: salaries or the electricity bill fall on some
 * weekday or other.
 */
export function weekdayIncome(days: DayTotal[]): ColumnDatum[] | null {
  if (days.length < MIN_DAYS_PER_WEEKDAY_CHART) return null;
  if (days.every((day) => day.income === 0)) return null;
  return WEEK.map((weekday) => {
    const { average } = bookFacts(
      days.filter((day) => weekdayOf(day.date) === weekday),
    );
    return { label: WEEKDAYS[weekday], values: [Math.round(average.income)] };
  });
}

/** Income of an average weekend day (Saturday, Sunday) and of another day. */
export function weekendIncome(
  days: DayTotal[],
): { weekend: number; weekday: number } | null {
  if (days.length < MIN_DAYS_PER_WEEKDAY_CHART) return null;
  const isWeekend = (day: DayTotal) => [0, 6].includes(weekdayOf(day.date));
  return {
    weekend: bookFacts(days.filter(isWeekend)).average.income,
    weekday: bookFacts(days.filter((day) => !isWeekend(day))).average.income,
  };
}

const MIN_DAYS_TO_MISS_ONE = 7;
const MOST_QUIET_DAYS = 0.3;

/**
 * Days before today without any income, at a resort that takes some on most days:
 * perhaps nobody wrote it down.
 */
export function quietDays(days: DayTotal[], today: string): string[] {
  const past = days.filter((day) => day.date < today);
  const quiet = past.filter((day) => day.income === 0);
  return past.length >= MIN_DAYS_TO_MISS_ONE &&
    quiet.length <= past.length * MOST_QUIET_DAYS
    ? quiet.map((day) => day.date)
    : [];
}

export type CalendarMonth = {
  /** "2026-12" */
  key: string;
  /** "Tháng 12/2026" */
  label: string;
  /** Weeks from Monday to Sunday; null where the month or the period has no day. */
  weeks: (string | null)[][];
};

/** The months of a period as calendar pages, oldest first. */
export function calendarMonths(range: {
  from: string;
  to: string;
}): CalendarMonth[] {
  return monthsOf(range).map(({ key, label, from, days }) => {
    const cells: (string | null)[] = Array<null>(
      WEEK.indexOf(weekdayOf(from)),
    ).fill(null);
    for (let i = 0; i < days; i++) {
      const date = addDays(from, i);
      cells.push(date >= range.from && date <= range.to ? date : null);
    }
    while (cells.length % 7 > 0) cells.push(null);
    return {
      key,
      label,
      weeks: Array.from({ length: cells.length / 7 }, (_, week) =>
        cells.slice(week * 7, week * 7 + 7),
      ),
    };
  });
}

/** Steps of colour on each side of zero in the calendar. */
export const HEAT_STEPS = 4;

/**
 * How strongly a day is coloured, −4 to 4: below zero it paid out more than it took
 * in. The root keeps ordinary days apart when one day is far larger than the rest.
 */
export function heatOf(net: number, largest: number): number {
  if (net === 0 || largest <= 0) return 0;
  const strength = Math.sqrt(Math.min(1, Math.abs(net) / largest));
  return Math.sign(net) * Math.max(1, Math.ceil(strength * HEAT_STEPS));
}

/** What the browser gets of an entry for the panel of a day. */
export type BookEntry = Pick<
  FinanceEntry,
  | "id"
  | "kind"
  | "number"
  | "entry_date"
  | "amount"
  | "category"
  | "payment_method"
  | "description"
>;

export const toBookEntry = (entry: FinanceEntry): BookEntry => ({
  id: entry.id,
  kind: entry.kind,
  number: entry.number,
  entry_date: entry.entry_date,
  amount: entry.amount,
  category: entry.category,
  payment_method: entry.payment_method,
  description: entry.description,
});

export type UnpaidBill = Pick<
  ExpenseRow,
  "id" | "number" | "expense_date" | "amount" | "category" | "description"
> & { supplier: string | null };

/** What the entries do not say: what was sold, who was paid and for what, what is owed. */
export type DayDetails = {
  /** By the id of the income; without those that list nothing (FR-F25). */
  sold: SoldItems;
  /** By the id of the expense; without those that have neither. */
  bought: Record<string, { supplier: string | null; items: LineItem[] }>;
  unpaid: UnpaidBill[];
  /** Records of which the bill was photographed (FR-F26), by id. */
  photos: Record<string, number>;
};

export function dayDetails(
  expenses: ExpenseRow[],
  sold: SoldItems,
  photos: Photos = {},
): DayDetails {
  const details: DayDetails = {
    sold,
    bought: {},
    unpaid: [],
    photos: Object.fromEntries(
      Object.entries(photos).map(([id, pictures]) => [id, pictures.length]),
    ),
  };
  for (const expense of expenses) {
    const supplier = expense.supplier_name;
    if (supplier || expense.items.length > 0) {
      details.bought[expense.id] = { supplier, items: expense.items };
    }
    if (expense.status === "draft") {
      details.unpaid.push({
        id: expense.id,
        number: expense.number,
        expense_date: expense.expense_date,
        amount: expense.amount,
        category: expense.category,
        description: expense.description,
        supplier,
      });
    }
  }
  return details;
}

export type DayPart = { label: string; total: number; entries: BookEntry[] };

/** One side of a day by income source or expense category, largest first. */
export function dayParts(
  entries: BookEntry[],
  kind: FinanceEntry["kind"],
): DayPart[] {
  const parts = new Map<string, DayPart>();
  for (const entry of entries) {
    if (entry.kind !== kind) continue;
    const label = entry.category || "Khác";
    const part = parts.get(label) ?? { label, total: 0, entries: [] };
    part.total += entry.amount;
    part.entries.push(entry);
    parts.set(label, part);
  }
  for (const part of parts.values()) {
    part.entries.sort((a, b) => b.amount - a.amount);
  }
  return [...parts.values()].sort((a, b) => b.total - a.total);
}
