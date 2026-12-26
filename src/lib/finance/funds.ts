import { byAccount } from "@/lib/finance/report";
import type { AccountBalance, FinanceEntry } from "@/lib/finance/types";

/**
 * What every fund held at the start and the end of a period (FR-D12). Nothing is stored:
 * the balance now, less what came after the period, is the balance at its end.
 */

export type FundLine = {
  opening: number;
  income: number;
  expense: number;
  closing: number;
};
export type Fund = FundLine & Pick<AccountBalance, "id" | "name" | "kind">;

export function fundsOf(
  balances: AccountBalance[],
  /** Of the period. */
  entries: FinanceEntry[],
  /** Everything dated after it. */
  later: FinanceEntry[],
): { funds: Fund[]; total: FundLine } {
  const inPeriod = byAccount(entries);
  const after = byAccount(later);
  const all = balances.map(({ id, name, kind, balance }): Fund => {
    const moved = inPeriod.get(id) ?? { in: 0, out: 0 };
    const since = after.get(id) ?? { in: 0, out: 0 };
    const closing = balance - since.in + since.out;
    return {
      id,
      name,
      kind,
      opening: closing - moved.in + moved.out,
      income: moved.in,
      expense: moved.out,
      closing,
    };
  });
  // A fund that never had anything says nothing; one out of use may still hold money.
  const funds = all.filter(
    (fund) => fund.opening || fund.income || fund.expense || fund.closing,
  );
  const sum = (key: keyof FundLine) =>
    all.reduce((total, fund) => total + fund[key], 0);
  return {
    funds,
    total: {
      opening: sum("opening"),
      income: sum("income"),
      expense: sum("expense"),
      closing: sum("closing"),
    },
  };
}

/** What all funds held together at the end of every day. */
export function closingByDay(
  opening: number,
  days: Array<{ date: string; income: number; expense: number }>,
): Map<string, number> {
  let sum = opening;
  return new Map(
    days.map(({ date, income, expense }) => {
      sum += income - expense;
      return [date, sum];
    }),
  );
}
