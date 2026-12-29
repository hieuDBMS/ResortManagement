import { shortText } from "@/lib/finance/cash-first";
import { byAccount } from "@/lib/finance/report";
import type { AccountBalance, FinanceEntry } from "@/lib/finance/types";

/**
 * What every fund held at the start and the end of a period (FR-D12). Nothing is stored:
 * the balance now, less what came after the period, is the balance at its end. A fund is
 * never shown below zero (FR-F31): what was spent beyond it is `short`.
 */

export type FundLine = {
  opening: number;
  income: number;
  expense: number;
  closing: number;
};
/** Spent beyond the money in the books, at the start and the end; 0 as a rule. */
export type Short = { opening: number; closing: number };
export type Fund = FundLine &
  Pick<AccountBalance, "id" | "name" | "kind"> & { short: Short };
export type PeriodFunds = { funds: Fund[]; total: FundLine; short: Short };

const held = (amount: number) => Math.max(0, amount);
const beyond = (amount: number) => Math.max(0, -amount);
const adding = <T>(rows: T[], valueOf: (row: T) => number) =>
  rows.reduce((sum, row) => sum + valueOf(row), 0);

export function fundsOf(
  balances: AccountBalance[],
  /** Of the period. */
  entries: FinanceEntry[],
  /** Everything dated after it. */
  later: FinanceEntry[],
): PeriodFunds {
  const inPeriod = byAccount(entries);
  const after = byAccount(later);
  const all = balances.map(({ id, name, kind, balance, short }): Fund => {
    const moved = inPeriod.get(id) ?? { in: 0, out: 0 };
    const since = after.get(id) ?? { in: 0, out: 0 };
    const closing = balance - short - since.in + since.out;
    const opening = closing - moved.in + moved.out;
    return {
      id,
      name,
      kind,
      opening: held(opening),
      income: moved.in,
      expense: moved.out,
      closing: held(closing),
      short: { opening: beyond(opening), closing: beyond(closing) },
    };
  });
  return {
    // A fund that never had anything says nothing; one out of use may still hold money.
    funds: all.filter(
      (fund) => fund.opening || fund.income || fund.expense || fund.closing,
    ),
    total: {
      opening: adding(all, (fund) => fund.opening),
      income: adding(all, (fund) => fund.income),
      expense: adding(all, (fund) => fund.expense),
      closing: adding(all, (fund) => fund.closing),
    },
    short: {
      opening: adding(all, (fund) => fund.short.opening),
      closing: adding(all, (fund) => fund.short.closing),
    },
  };
}

/** What all funds held together at the end of every day. */
export function closingByDay(
  funds: Fund[],
  entries: FinanceEntry[],
  /** In order. */
  dates: string[],
): Map<string, number> {
  const now = new Map(
    funds.map(({ id, opening, short }) => [id, opening - short.opening]),
  );
  const days = new Map<string, FinanceEntry[]>();
  for (const entry of entries) {
    const day = days.get(entry.entry_date);
    if (day) day.push(entry);
    else days.set(entry.entry_date, [entry]);
  }
  return new Map(
    dates.map((date) => {
      for (const { account_id, kind, amount } of days.get(date) ?? []) {
        const before = now.get(account_id);
        // What the boss pays back is in no fund (FR-F30).
        if (before === undefined) continue;
        now.set(account_id, before + (kind === "income" ? amount : -amount));
      }
      return [date, adding([...now.values()], held)];
    }),
  );
}

/** Why opening + income − expense is not the closing balance; none when it is. */
export const shortNotes = (
  { opening, closing }: Short,
  unit: string,
): string[] => [
  ...(opening > 0 ? [`${shortText(opening)} khi bắt đầu ${unit}.`] : []),
  ...(closing > 0 ? [`${shortText(closing)} khi hết ${unit}.`] : []),
];
