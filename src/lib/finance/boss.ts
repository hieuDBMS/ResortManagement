import { BOOK_ORDER, type FinanceBook } from "@/lib/finance/books";
import { sameName } from "@/lib/finance/sources";
import type { AccountOption } from "@/lib/finance/types";
import { formatVND } from "@/lib/format";

/**
 * Only the restaurant has funds. What the garden, the ponds and the animals spend is written
 * down as it is spent, and the boss pays it back at the end of the month (FR-F30). Every paid
 * expense names where its money came from, so these two stand beside the funds under fixed
 * names: what the boss still owes, and what is settled. They hold no money and have no balance.
 */
export const OWED = "Sếp trả cuối tháng";
export const SETTLED = "Sếp đã trả";

/** Stands for OWED where it may not be on the list yet: the server adds it. */
export const BOSS = "boss";

type Named = { name: string };

export const isOwed = ({ name }: Named): boolean => name === OWED;
export const isBoss = ({ name }: Named): boolean =>
  name === OWED || name === SETTLED;

/** The departments that pay from the funds. */
const WITH_FUNDS = ["Nhà hàng", "Quầy bar"];
export const paysFromFunds = (department: string): boolean =>
  WITH_FUNDS.some((name) => sameName(name, department));

/** Where the money of several expenses can come from: the boss first, then the funds. */
export const payerOptions = (accounts: AccountOption[]) => [
  { value: accounts.find(isOwed)?.id ?? BOSS, label: OWED },
  ...accounts
    .filter((account) => !isBoss(account))
    .map(({ id, name }) => ({ value: id, label: name })),
];

/** What a form offers: "Sếp đã trả" only where the record has it already. */
export const payersFor = (accounts: AccountOption[], current?: string | null) =>
  accounts.filter(({ id, name }) => name !== SETTLED || id === current);

type Spent = { department: string | null; amount: number };
export type DepartmentTotal = { name: string; total: number };

const sumOf = (rows: Spent[]) =>
  rows.reduce((sum, { amount }) => sum + amount, 0);

/** The largest first. */
function byDepartment(rows: Spent[]): DepartmentTotal[] {
  const totals = new Map<string, DepartmentTotal>();
  for (const { department, amount } of rows) {
    const name = department ?? "Khác";
    const { total } = totals.get(name) ?? { total: 0 };
    totals.set(name, { name, total: total + amount });
  }
  return [...totals.values()].sort(
    (a, b) => b.total - a.total || a.name.localeCompare(b.name, "vi"),
  );
}

/** What one area spent in one month: each is paid back by itself (FR-F29). */
export type OwedMonth = {
  book: FinanceBook;
  /** "2026-12" */
  month: string;
  total: number;
  count: number;
  departments: DepartmentTotal[];
};

/** What the boss has to pay back, by month and area, the latest month first. */
export function owedByMonth<
  Row extends Spent & { entry_date: string; book: FinanceBook },
>(rows: Row[]): OwedMonth[] {
  const parts = new Map<string, Row[]>();
  for (const row of rows) {
    const key = `${row.entry_date.slice(0, 7)} ${row.book}`;
    parts.set(key, [...(parts.get(key) ?? []), row]);
  }
  return [...parts.values()]
    .map((spent) => ({
      book: spent[0].book,
      month: spent[0].entry_date.slice(0, 7),
      total: sumOf(spent),
      count: spent.length,
      departments: byDepartment(spent),
    }))
    .sort(
      (a, b) =>
        b.month.localeCompare(a.month) ||
        BOOK_ORDER.indexOf(a.book) - BOOK_ORDER.indexOf(b.book),
    );
}

/** Expenses of a period that no fund paid, by department. */
export const besideFunds = (
  entries: Array<Spent & { kind: string; account: string }>,
): DepartmentTotal[] =>
  byDepartment(
    entries.filter(
      ({ kind, account }) => kind === "expense" && isBoss({ name: account }),
    ),
  );

/** Why the funds do not add up to all expenses; null when they do. */
export function besideFundsNote(departments: DepartmentTotal[]): string | null {
  if (departments.length === 0) return null;
  const total = departments.reduce((sum, { total }) => sum + total, 0);
  const parts = departments.map(
    ({ name, total }) => `${name} ${formatVND(total)}`,
  );
  return `Không tính vào quỹ: ${formatVND(total)} các bộ phận đã chi, sếp trả cuối tháng (${parts.join(", ")}).`;
}
