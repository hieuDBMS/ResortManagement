import { describe, expect, it } from "vitest";

import {
  byPayer,
  fundBook,
  fundOf,
  insteadNote,
  shortText,
  withPayer,
  type CashEntry,
  type FundTotals,
} from "@/lib/finance/cash-first";
import type { ExpenseRow, FinanceEntry } from "@/lib/finance/types";

const fund = (
  id: string,
  kind: FundTotals["kind"],
  balance: number,
  more: Partial<FundTotals> = {},
): FundTotals => ({
  id,
  name: id === "till" ? "Quỹ tiền mặt" : id === "bank" ? "Ngân hàng" : id,
  kind,
  bank_name: null,
  account_no: null,
  opening_balance: 0,
  is_active: true,
  total_in: 0,
  total_out: 0,
  balance,
  ...more,
});
let next = 0;
const entry = (
  id: string,
  day: number,
  amount: number,
  more: Partial<CashEntry> = {},
): CashEntry => ({
  id,
  kind: amount > 0 ? "income" : "expense",
  number: `P-${String((next += 1)).padStart(4, "0")}`,
  entry_date: `2026-12-${String(day).padStart(2, "0")}`,
  amount: Math.abs(amount),
  account_id: "till",
  ...more,
});
const METHODS = [
  { name: "Quét QR", default_account_id: "other" },
  { name: "Chuyển khoản", default_account_id: "bank" },
];
/** The totals that the database would give for these entries of the cash fund. */
const book = (entries: CashEntry[], bank = 1000, opening = 0) => {
  const sum = (kind: string) =>
    entries
      .filter((e) => e.kind === kind)
      .reduce((total, { amount }) => total + amount, 0);
  const till = {
    opening_balance: opening,
    total_in: sum("income"),
    total_out: sum("expense"),
  };
  return fundBook(
    [
      fund("till", "cash", opening + till.total_in - till.total_out, till),
      fund("bank", "bank", bank, { total_in: bank }),
    ],
    entries,
    METHODS,
  );
};
const amounts = ({ balances }: ReturnType<typeof fundBook>) =>
  balances.map(({ balance, short }) => [balance, short]);

describe("cash first, then the bank (FR-F31)", () => {
  it("leaves everything alone while there is enough cash", () => {
    const result = book([entry("a", 1, 500), entry("b", 2, -500)]);
    expect(result.instead).toEqual([]);
    expect(amounts(result)).toEqual([
      [0, 0],
      [1000, 0],
    ]);
  });

  it("pays an expense from the bank as a whole, never in two parts", () => {
    const result = book([
      entry("a", 1, 500),
      entry("large", 2, -600),
      entry("small", 3, -450),
    ]);
    expect(result.instead).toEqual(["large"]);
    // The total stays what it was: 500 + 1000 − 600 − 450.
    expect(amounts(result)).toEqual([
      [50, 0],
      [400, 0],
    ]);
    expect(result.balances.map((f) => [f.total_in, f.total_out])).toEqual([
      [500, 450],
      [1000, 600],
    ]);
    expect(result.bank).toEqual({
      id: "bank",
      name: "Ngân hàng",
      method: "Chuyển khoản",
    });
  });

  it("goes by the day, not by when it was typed, incomes of a day first", () => {
    const entries = [
      entry("spent", 5, -300),
      entry("came", 5, 300),
      entry("late", 4, -100),
    ];
    // The late one finds nothing on the 4th; the money of the 5th pays the 5th.
    expect(book(entries).instead).toEqual(["late"]);
    expect(book(entries.toReversed()).instead).toEqual(["late"]);
  });

  it("is right again after a late income", () => {
    const entries = [entry("a", 5, -300)];
    expect(book(entries).instead).toEqual(["a"]);
    expect(book([...entries, entry("b", 3, 300)]).instead).toEqual([]);
    expect(book(entries, 1000, 300).instead).toEqual([]);
  });

  it("says what was spent beyond the books instead of a minus", () => {
    expect(amounts(book([entry("a", 1, -700)], 500))).toEqual([
      [0, 0],
      [0, 200],
    ]);
  });

  it("knows several cash funds, each with its own money", () => {
    const entries = [
      entry("a", 1, 500),
      entry("b", 2, -200, { account_id: "safe" }),
      entry("c", 2, -500),
    ];
    const result = fundBook(
      [
        fund("till", "cash", 0),
        fund("safe", "cash", -200),
        fund("bank", "bank", 900),
      ],
      entries,
      [],
    );
    expect(result.instead).toEqual(["b"]);
    expect(amounts(result).map(([balance]) => balance)).toEqual([0, 0, 700]);
    expect(result.bank?.method).toBeNull();
  });

  it("without a bank account keeps the expense and still shows no minus", () => {
    const result = fundBook(
      [fund("till", "cash", -100)],
      [entry("a", 1, -100)],
      [],
    );
    expect(result).toMatchObject({ instead: [], bank: null });
    expect(amounts(result)).toEqual([[0, 100]]);
  });

  it("takes a bank account in use before one that is not", () => {
    const result = fundBook(
      [
        fund("till", "cash", -100),
        fund("closed", "bank", 0, { is_active: false }),
        fund("bank", "bank", 500),
      ],
      [entry("a", 1, -100)],
      [],
    );
    expect(result.bank?.id).toBe("bank");
  });
});

describe("what a record says about its fund", () => {
  const paid = (id: string) =>
    ({
      id,
      kind: "expense",
      amount: 600,
      account_id: "till",
      account: "Quỹ tiền mặt",
      payment_method: "Tiền mặt",
    }) as FinanceEntry;
  const result = {
    instead: ["a"],
    bank: { id: "bank", name: "Ngân hàng", method: "Chuyển khoản" },
  };

  it("moves it to the account that paid, and says why", () => {
    const entries = byPayer([paid("a"), paid("b")], result);
    expect(entries.map(fundOf)).toEqual([
      "Ngân hàng (thay tiền mặt)",
      "Quỹ tiền mặt",
    ]);
    expect(entries[0]).toMatchObject({
      account_id: "bank",
      payment_method: "Chuyển khoản",
      amount: 600,
    });
    expect(insteadNote(entries)!.replace(/\s/g, " ")).toBe(
      "Tiền mặt không đủ nên 1 khoản chi, 600 ₫, tính vào Ngân hàng.",
    );
    expect(insteadNote([paid("b")])).toBeNull();
  });

  it("keeps what was chosen in the list, to be edited", () => {
    const rows = [{ id: "a", account_id: "till" }, { id: "b" }] as ExpenseRow[];
    expect(withPayer(rows, result)).toEqual([
      { id: "a", account_id: "till", paid_by: "Ngân hàng" },
      { id: "b" },
    ]);
    expect(withPayer(rows, { instead: [], bank: result.bank })).toBe(rows);
  });

  it("says a shortage in words", () => {
    expect(shortText(1500).replace(/\s/g, " ")).toBe(
      "Đã chi nhiều hơn tiền ghi trong quỹ 1.500 ₫",
    );
  });
});
