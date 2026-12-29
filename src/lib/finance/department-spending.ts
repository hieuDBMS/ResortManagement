import { formatQuantity, itemAmount } from "@/lib/finance/items";
import type { ExpenseRow } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";

/**
 * What every department spent in a month, day by day (FR-D14): the garden, the ponds and the
 * animals beside the restaurant. Added up from the list of expenses, so it says the same
 * as that list and as the report.
 */

export type DepartmentSpending = {
  id: string;
  name: string;
  total: number;
  /** Part of everything that was spent, 0 to 1. */
  share: number;
  /** Things bought: items, or the expense itself when it lists none. */
  lines: number;
  /** The latest day first. */
  days: Array<{ date: string; total: number; what: string[]; more: number }>;
};

/** A day with up to this many things names all of them. */
const SHORT_DAY = 10;
/** A day at the market has dozens: these say what it was about. */
const LARGEST = 6;

type Bought = { words: string; amount: number };

/** "Phân bò, 3 bao: 600.000 ₫" */
const boughtWith = ({ items, description, amount }: ExpenseRow): Bought[] =>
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

export function spendingByDepartment(
  expenses: ExpenseRow[],
): DepartmentSpending[] {
  const paid = expenses.filter(({ status }) => status === "paid");
  const all = paid.reduce((sum, { amount }) => sum + amount, 0);
  const departments = new Map<string, ExpenseRow[]>();
  for (const row of paid) {
    const list = departments.get(row.department_id);
    if (list) list.push(row);
    else departments.set(row.department_id, [row]);
  }
  return [...departments]
    .map(([id, rows]) => {
      const days = new Map<string, { total: number; bought: Bought[] }>();
      for (const row of rows) {
        const date = row.expense_date;
        const day = days.get(date) ?? { total: 0, bought: [] };
        day.total += row.amount;
        day.bought.push(...boughtWith(row));
        days.set(date, day);
      }
      const total = rows.reduce((sum, { amount }) => sum + amount, 0);
      return {
        id,
        name: rows[0].department,
        total,
        share: all > 0 ? total / all : 0,
        lines: [...days.values()].reduce(
          (sum, { bought }) => sum + bought.length,
          0,
        ),
        days: [...days]
          .map(([date, { total, bought }]) => ({
            date,
            total,
            ...named(bought),
          }))
          .sort((a, b) => b.date.localeCompare(a.date)),
      };
    })
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "vi"));
}
