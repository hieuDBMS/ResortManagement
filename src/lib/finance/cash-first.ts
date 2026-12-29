import type {
  AccountBalance,
  ExpenseRow,
  FinanceEntry,
} from "@/lib/finance/types";
import { formatVND } from "@/lib/format";

/**
 * A fund never goes below zero (FR-F31, ADR 0030). Cash pays first; an expense that the cash
 * of that day cannot pay whole is paid by bank transfer instead. What the manager wrote down
 * stays as it is: this is worked out from the books each time, so it is right again after a
 * late or corrected record. Nothing here changes a total of incomes or expenses.
 */

/** A fund as the database adds it up. */
export type FundTotals = Omit<AccountBalance, "short">;
export type CashEntry = Pick<
  FinanceEntry,
  "id" | "kind" | "number" | "entry_date" | "amount" | "account_id"
>;
export type FundBook = {
  balances: AccountBalance[];
  /** The cash expenses that the bank paid, by id, and the bank account. */
  instead: string[];
  bank: { id: string; name: string; method: string | null } | null;
};

/** Money that came in on a day can be spent on that day, whatever was typed first. */
const inOrder = (a: CashEntry, b: CashEntry) =>
  a.entry_date.localeCompare(b.entry_date) ||
  (a.kind === b.kind
    ? a.number.localeCompare(b.number) || a.id.localeCompare(b.id)
    : a.kind === "income"
      ? -1
      : 1);

export function fundBook(
  /** In their usual order. */
  funds: FundTotals[],
  /** Every income and paid expense of the cash funds since the books began. */
  entries: CashEntry[],
  methods: Array<{ name: string; default_account_id: string | null }>,
): FundBook {
  const banks = funds.filter(({ kind }) => kind === "bank");
  const bank = banks.find(({ is_active }) => is_active) ?? banks[0];
  const cash = new Map(
    funds
      .filter(({ kind }) => kind === "cash")
      .map((fund) => [fund.id, fund.opening_balance]),
  );
  const instead: string[] = [];
  /** What left or came to a fund besides what was written down. */
  const moved = new Map<string, number>();
  for (const { id, kind, amount, account_id } of entries.toSorted(inOrder)) {
    const held = cash.get(account_id);
    if (held === undefined) continue;
    if (kind === "income") cash.set(account_id, held + amount);
    else if (held >= amount || !bank) cash.set(account_id, held - amount);
    else {
      instead.push(id);
      moved.set(account_id, (moved.get(account_id) ?? 0) + amount);
      moved.set(bank.id, (moved.get(bank.id) ?? 0) - amount);
    }
  }
  return {
    balances: funds.map((fund) => {
      const change = moved.get(fund.id) ?? 0;
      const balance = fund.balance + change;
      return {
        ...fund,
        total_out: fund.total_out - change,
        balance: Math.max(0, balance),
        short: Math.max(0, -balance),
      };
    }),
    instead,
    bank: bank
      ? {
          id: bank.id,
          name: bank.name,
          method:
            methods.find((m) => m.default_account_id === bank.id)?.name ?? null,
        }
      : null,
  };
}

/** The entries with the fund that really paid, for everything that is said about funds. */
export function byPayer(
  entries: FinanceEntry[],
  { instead, bank }: Pick<FundBook, "instead" | "bank">,
): FinanceEntry[] {
  if (!bank || instead.length === 0) return entries;
  const ids = new Set(instead);
  return entries.map((entry) =>
    ids.has(entry.id)
      ? {
          ...entry,
          account_id: bank.id,
          account: bank.name,
          payment_method: bank.method ?? entry.payment_method,
          instead_of_cash: true,
        }
      : entry,
  );
}

/** The same for the list, where a record keeps the fund that was chosen to be edited. */
export function withPayer(
  rows: ExpenseRow[],
  { instead, bank }: Pick<FundBook, "instead" | "bank">,
): ExpenseRow[] {
  if (!bank || instead.length === 0) return rows;
  const ids = new Set(instead);
  return rows.map((row) =>
    ids.has(row.id) ? { ...row, paid_by: bank.name } : row,
  );
}

export const INSTEAD = "thay tiền mặt";

/** "Tài khoản ngân hàng (thay tiền mặt)" */
export const fundOf = ({
  account,
  instead_of_cash,
}: Pick<FinanceEntry, "account" | "instead_of_cash">): string =>
  instead_of_cash ? `${account} (${INSTEAD})` : account;

/** Which expenses the bank paid for the cash fund; null when there are none. */
export function insteadNote(entries: FinanceEntry[]): string | null {
  const paid = entries.filter((entry) => entry.instead_of_cash);
  if (paid.length === 0) return null;
  const total = paid.reduce((sum, { amount }) => sum + amount, 0);
  return `Tiền mặt không đủ nên ${paid.length} khoản chi, ${formatVND(total)}, tính vào ${paid[0].account}.`;
}

/** Shown where a balance would be below zero: what was spent beyond the money in the books. */
export const shortText = (amount: number): string =>
  `Đã chi nhiều hơn tiền ghi trong quỹ ${formatVND(amount)}`;
