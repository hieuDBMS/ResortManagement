import { formatQuantity, itemAmount } from "@/lib/finance/items";
import {
  departmentOfEntry,
  resultsByDepartment,
  type Result,
} from "@/lib/finance/result";
import type { ExpenseRow, FinanceEntry } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";

/**
 * What every department brought in and spent in a month, day by day (FR-D14, FR-D15): the
 * garden, the ponds and the animals beside the restaurant. The amounts come from the same
 * entries as the report; the list of expenses only says what was bought.
 */

export type DepartmentDay = {
  date: string;
  income: number;
  /** How many incomes there were. */
  incomes: number;
  expense: number;
  what: string[];
  more: number;
};
export type DepartmentMonth = Result & {
  incomes: number;
  /** Things bought: items, or the expense itself when it lists none. */
  lines: number;
  /** The latest day first. */
  days: DepartmentDay[];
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

const NOTHING = { income: 0, incomes: 0, expense: 0 };
type Day = typeof NOTHING & { bought: Bought[] };

export function departmentBook(
  /** Of the month. */
  entries: FinanceEntry[],
  expenses: ExpenseRow[],
): DepartmentMonth[] {
  const items = new Map(expenses.map((row) => [row.id, row.items]));
  const departments = new Map<string, Map<string, Day>>();
  for (const entry of entries) {
    const name = departmentOfEntry(entry);
    const days = departments.get(name) ?? new Map<string, Day>();
    departments.set(name, days);
    const day = days.get(entry.entry_date) ?? { ...NOTHING, bought: [] };
    days.set(entry.entry_date, day);
    day[entry.kind] += entry.amount;
    if (entry.kind === "income") day.incomes += 1;
    else {
      day.bought.push(
        ...boughtWith({ ...entry, items: items.get(entry.id) ?? [] }),
      );
    }
  }
  return resultsByDepartment(entries).map((result) => {
    const days = [...departments.get(result.name)!];
    const adding = (of: (day: Day) => number) =>
      days.reduce((sum, [, day]) => sum + of(day), 0);
    return {
      ...result,
      incomes: adding((day) => day.incomes),
      lines: adding((day) => day.bought.length),
      days: days
        .map(([date, { bought, ...day }]) => ({
          date,
          ...day,
          ...named(bought),
        }))
        .sort((a, b) => b.date.localeCompare(a.date)),
    };
  });
}
