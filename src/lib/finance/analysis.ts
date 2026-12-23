import { itemAmount } from "@/lib/finance/items";
import {
  CAPITAL_CATEGORY,
  type BreakdownRow,
  type Totals,
} from "@/lib/finance/report";
import { daysBetween } from "@/lib/finance/range";
import { BAR_SOURCE, RESTAURANT_SOURCE } from "@/lib/finance/sources";
import type { ExpenseRow, FinanceEntry } from "@/lib/finance/types";

/**
 * The deeper part of the finance report (FR-D10): where the income came from and went,
 * what moved a total, running costs against income, and what was paid for the same item
 * before.
 */

/* --------------------------------- Where the money came from and went */

export type FlowStep = {
  label: string;
  amount: number;
  /** Both ends of its bar, in VND. */
  from: number;
  to: number;
  kind: "source" | "income" | "expense" | "left";
};

type Part = { label: string; value: number };

const SOURCE_ROWS = 6;
const EXPENSE_ROWS = 7;

/** The largest parts, with the small ones together at the end; never a single one. */
function largest(parts: Part[], count: number, noun: string): Part[] {
  const some = parts.filter((part) => part.value > 0);
  if (some.length <= count + 1) return some;
  const rest = some.slice(count);
  return [
    ...some.slice(0, count),
    {
      label: `${rest.length} ${noun} khác`,
      value: rest.reduce((sum, part) => sum + part.value, 0),
    },
  ];
}

/**
 * Adds one source of income after another up to the total (FR-F24), takes off one expense
 * category after another, and ends with what is left. Both lists come largest first. A
 * single source would only repeat the total, so it is left out.
 */
export function moneyFlow(sources: Part[], expenses: Part[]): FlowStep[] {
  const steps: FlowStep[] = [];
  let income = 0;
  const parts = largest(sources, SOURCE_ROWS, "nguồn");
  for (const { label, value } of parts) {
    const from = income;
    income += value;
    if (parts.length < 2) continue;
    steps.push({ label, amount: value, from, to: income, kind: "source" });
  }
  steps.push({
    label: "Tổng thu",
    amount: income,
    from: 0,
    to: income,
    kind: "income",
  });
  let left = income;
  for (const { label, value } of largest(expenses, EXPENSE_ROWS, "hạng mục")) {
    const to = left;
    left -= value;
    steps.push({ label, amount: value, from: left, to, kind: "expense" });
  }
  steps.push({
    label: left < 0 ? "Chi vượt thu" : "Còn lại",
    amount: left,
    from: Math.min(0, left),
    to: Math.max(0, left),
    kind: "left",
  });
  return steps;
}

/* ----------------------------------------- Income that comes now and then */

/** A source younger than this many weeks is judged as if it were this old. */
const FEWEST_WEEKS = 4;

/**
 * Sources with no income in more than half of the weeks since their first one, such as a
 * harvest of rice or shrimp (FR-F24). A month without them is no fall, and the day they
 * were sold on says nothing about that weekday. Only weeks with any income at all count:
 * in books that are a week old, or have a hole, nothing is missing from a source.
 */
export function occasionalSources(
  entries: Pick<FinanceEntry, "kind" | "entry_date" | "category">[],
  /** Entries after this day do not count. */
  lastDay: string,
): Set<string> {
  /** By source: the weeks with income, counted back from the last day. */
  const weeks = new Map<string, Set<number>>();
  const kept = new Set<number>();
  for (const { kind, entry_date, category } of entries) {
    if (kind !== "income" || entry_date > lastDay) continue;
    const week = Math.floor((daysBetween(entry_date, lastDay) - 1) / 7);
    kept.add(week);
    const known = weeks.get(category);
    if (known) known.add(week);
    else weeks.set(category, new Set([week]));
  }
  return new Set(
    [...weeks].flatMap(([source, known]) => {
      const first = Math.max(...known);
      const since = [...kept].filter((week) => week <= first).length;
      const age = Math.max(since, Math.min(FEWEST_WEEKS, kept.size));
      return known.size * 2 < age ? [source] : [];
    }),
  );
}

/** Says which sources a figure does without; empty when it has them all. */
export function leftOutNote(sources: string[]): string {
  if (sources.length === 0) return "";
  const names =
    sources.length > 3 ? `${sources.length} nguồn` : sources.join(", ");
  return `Không tính ${names}: chỉ có tiền theo đợt.`;
}

/* --------------------------------------------------- What moved a total */

/** Smaller changes explain nothing. */
const MIN_DRIVER = 1_000_000;

/** The source or category that moved a total most, in the direction it went. */
export function driverOf(
  rows: BreakdownRow[],
): { label: string; diff: number } | null {
  let total = 0;
  for (const { change } of rows) {
    if (change) total += change.current - change.previous;
  }
  let found: { label: string; diff: number } | null = null;
  for (const { label, change } of rows) {
    if (!change) continue;
    const diff = change.current - change.previous;
    if (Math.sign(diff) !== Math.sign(total)) continue;
    if (Math.abs(diff) < MIN_DRIVER) continue;
    if (!found || Math.abs(diff) > Math.abs(found.diff)) {
      found = { label, diff };
    }
  }
  return found;
}

/* ------------------------------------------------ Costs against income */

export type CostRatio = {
  name: string;
  /** What is divided by what, in words. */
  hint: string;
  current: number;
  /** Null when the days compared have no such income. */
  previous: number | null;
};

/** Categories by their seeded names, like CAPITAL_CATEGORY: a row without any is left out. */
const RATIOS: Array<{
  name: string;
  hint: string;
  costs: (label: string) => boolean;
  /** The sources of income the cost belongs to; all of them when left out. */
  income?: string[];
}> = [
  {
    name: "Giá vốn ăn uống",
    hint: "Thực phẩm và đồ uống trên tiền thu nhà hàng, quầy bar",
    costs: (label) => ["Thực phẩm", "Đồ uống"].includes(label),
    income: [RESTAURANT_SOURCE, BAR_SOURCE],
  },
  {
    name: "Lương & bảo hiểm",
    hint: "Trên tổng tiền thu",
    costs: (label) => label === "Lương & bảo hiểm",
  },
  {
    name: "Điện, nước, gas",
    hint: "Trên tổng tiền thu",
    costs: (label) => label === "Điện, nước, gas",
  },
  {
    name: "Chi vận hành",
    hint: "Mọi khoản chi trừ đầu tư tài sản, trên tổng tiền thu",
    costs: (label) => label !== CAPITAL_CATEGORY,
  },
];

export function costRatios(
  income: BreakdownRow[],
  expense: BreakdownRow[],
): CostRatio[] {
  return RATIOS.flatMap(({ name, hint, costs, income: sources }) => {
    const base = income.filter((r) => !sources || sources.includes(r.label));
    const cost = expense.filter((r) => costs(r.label));
    const ratio = (pick: (row: BreakdownRow) => number) => {
      const sum = (rows: BreakdownRow[]) =>
        rows.reduce((total, row) => total + pick(row), 0);
      return sum(base) > 0 ? sum(cost) / sum(base) : null;
    };
    // The same days on both sides, or the whole period without a comparison.
    const current = ratio((r) => r.change?.current ?? r.value);
    if (!current) return [];
    const previous = ratio((r) => r.change?.previous ?? 0);
    return [{ name, hint, current, previous }];
  });
}

/* ------------------------------------------------------- What was bought */

export type ItemTotal = {
  name: string;
  unit: string;
  quantity: number;
  amount: number;
  /** How many times it was bought. */
  count: number;
};

/** The same item only with the same name, accents included, and the same unit. */
const itemKey = (name: string, unit: string) =>
  `${name.trim().toLocaleLowerCase("vi")}\n${unit.trim().toLocaleLowerCase("vi")}`;

/** Items of the paid expenses added up, the most money first. Discounts are no items. */
export function itemTotals(expenses: ExpenseRow[]): ItemTotal[] {
  const totals = new Map<string, ItemTotal>();
  for (const expense of expenses) {
    if (expense.status !== "paid") continue;
    for (const item of expense.items) {
      const amount = itemAmount(item);
      if (amount <= 0) continue;
      const key = itemKey(item.name, item.unit);
      const total = totals.get(key);
      if (total) {
        total.quantity += item.quantity;
        total.amount += amount;
        total.count += 1;
      } else {
        totals.set(key, {
          name: item.name.trim(),
          unit: item.unit.trim(),
          quantity: item.quantity,
          amount,
          count: 1,
        });
      }
    }
  }
  return [...totals.values()].sort((a, b) => b.amount - a.amount);
}

export type PricedItem = ItemTotal & {
  /** Average price of one, weighed by how much was bought. */
  price: number;
  /** The same in the period compared with; null when it was not bought then. */
  before: number | null;
  /** Paid more (or less, below zero) than the same quantity cost before. */
  extra: number;
};

export function withPrices(
  now: ItemTotal[],
  before: ItemTotal[],
): PricedItem[] {
  const old = new Map(
    before.map((i) => [itemKey(i.name, i.unit), i.amount / i.quantity]),
  );
  return now.map((item) => {
    const price = item.amount / item.quantity;
    const was = old.get(itemKey(item.name, item.unit)) ?? null;
    return {
      ...item,
      price,
      before: was,
      extra: was === null ? 0 : Math.round((price - was) * item.quantity),
    };
  });
}

export type PriceChange = Pick<PricedItem, "name" | "unit" | "extra"> & {
  before: number;
  now: number;
};

const MIN_PRICE_CHANGE = 0.05;
/** A few thousand đồng are not worth a line. */
const MIN_EXTRA = 20_000;

/** Items whose average price moved by 5% or more, the dearest change first. */
export function priceChanges(
  now: ItemTotal[],
  before: ItemTotal[],
): PriceChange[] {
  return withPrices(now, before)
    .flatMap(({ name, unit, price, before: was, extra }) =>
      was === null ||
      Math.abs(price - was) < was * MIN_PRICE_CHANGE ||
      Math.abs(extra) < MIN_EXTRA
        ? []
        : [{ name, unit, before: was, now: price, extra }],
    )
    .sort((a, b) => b.extra - a.extra);
}

/** The other side of a comparison holds records, so that a change means something. */
export const hasBase = (compared: { previous: Totals } | null): boolean =>
  compared !== null &&
  (compared.previous.income > 0 || compared.previous.expense > 0);
