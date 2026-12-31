import { BOOKS, type FinanceBook } from "@/lib/finance/books";
import { formatQuantity, itemAmount, type LineItem } from "@/lib/finance/items";
import {
  bestFirst,
  departmentOfEntry,
  resultOf,
  type Result,
} from "@/lib/finance/result";
import type { ExpenseRow, FinanceEntry } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";

/**
 * What every department of an area brought in and spent, day by day (FR-D14, FR-D15). The
 * amounts come from the same entries as the report; the lists of expenses only say what was
 * bought. A day is the smallest part: any period is some of these days added up, in the
 * browser and without asking the server again.
 */

export type DepartmentDay = {
  /** Of the department. */
  name: string;
  date: string;
  income: number;
  expense: number;
  /** Incomes and expenses that were written down. */
  count: number;
  /** Where the income came from, "Tiền phòng". */
  sources: string[];
  /** Things bought with their amounts; none for older months. */
  what: string[];
  /** Things bought that `what` does not name. */
  more: number;
};

/** A day with up to this many things names all of them. */
const SHORT_DAY = 10;
/** A day at the market has dozens: these say what it was about. */
const LARGEST = 6;

type Bought = { words: string; amount: number };

/** "Phân bò, 3 bao: 600.000 ₫" */
const boughtWith = ({
  items,
  description,
  amount,
}: Pick<ExpenseRow, "items" | "description" | "amount">): Bought[] =>
  items.length === 0
    ? [{ words: `${description}: ${formatVND(amount)}`, amount }]
    : items.map((item) => ({
        words: [
          item.name,
          item.quantity === 1 && !item.unit ? "" : `, ${formatQuantity(item)}`,
          `: ${formatVND(itemAmount(item))}`,
        ].join(""),
        amount: itemAmount(item),
      }));

/** What a day names: all of it in the order it was written down, or the largest things. */
function named(bought: Bought[]) {
  const shown =
    bought.length > SHORT_DAY
      ? bought.toSorted((a, b) => b.amount - a.amount).slice(0, LARGEST)
      : bought;
  return {
    what: shown.map(({ words }) => words),
    more: bought.length - shown.length,
  };
}

/**
 * Every day on which a department brought in or spent something, the latest first. An area
 * that is not divided has one department, called as itself.
 */
export function departmentDays(
  book: FinanceBook,
  entries: FinanceEntry[],
  /** The items of the expenses that have some, by their ids. */
  items: Record<string, LineItem[]>,
  /** Days before this one have their amounts only. */
  namedFrom: string,
): DepartmentDay[] {
  const { departments, area } = BOOKS[book];
  const days = new Map<string, { day: DepartmentDay; bought: Bought[] }>();
  for (const entry of entries) {
    const name = departments ? departmentOfEntry(entry) : area;
    const key = `${entry.entry_date} ${name}`;
    const found = days.get(key) ?? {
      day: {
        name,
        date: entry.entry_date,
        income: 0,
        expense: 0,
        count: 0,
        sources: [],
        what: [],
        more: 0,
      },
      bought: [],
    };
    days.set(key, found);
    const { day, bought } = found;
    day[entry.kind] += entry.amount;
    day.count += 1;
    if (entry.kind === "income") {
      if (!day.sources.includes(entry.category))
        day.sources.push(entry.category);
    } else if (entry.entry_date >= namedFrom) {
      bought.push(...boughtWith({ ...entry, items: items[entry.id] ?? [] }));
    }
  }
  return [...days.values()]
    .map(({ day, bought }) => ({ ...day, ...named(bought) }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export type DepartmentResult = Result & {
  sources: string[];
  /** The latest first. */
  days: DepartmentDay[];
};

type Dates = { from: string; to: string };
type Amounts = { date: string; income: number; expense: number; count: number };

export const daysIn = <Day extends { date: string }>(
  days: Day[],
  { from, to }: Dates,
): Day[] => days.filter(({ date }) => date >= from && date <= to);

export const sumOfDays = (days: Amounts[]) =>
  days.reduce(
    (sum, { income, expense, count }) => ({
      income: sum.income + income,
      expense: sum.expense + expense,
      count: sum.count + count,
    }),
    { income: 0, expense: 0, count: 0 },
  );

/** Every department that has something in the period, the best first. */
export function departmentsIn(
  days: DepartmentDay[],
  period: Dates,
): DepartmentResult[] {
  const departments = new Map<string, DepartmentDay[]>();
  for (const day of daysIn(days, period)) {
    departments.set(day.name, [...(departments.get(day.name) ?? []), day]);
  }
  return [...departments]
    .map(([name, own]) => ({
      ...resultOf(name, sumOfDays(own)),
      sources: [...new Set(own.flatMap(({ sources }) => sources))],
      days: own,
    }))
    .sort(bestFirst);
}

/** Departments that have something on other days but nothing in the period. */
export const quietDepartments = (
  days: DepartmentDay[],
  period: Dates,
): string[] => {
  const busy = new Set(daysIn(days, period).map(({ name }) => name));
  return [...new Set(days.map(({ name }) => name))]
    .filter((name) => !busy.has(name))
    .sort((a, b) => a.localeCompare(b, "vi"));
};
