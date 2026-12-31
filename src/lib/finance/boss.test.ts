import { describe, expect, it } from "vitest";

import {
  besideFunds,
  besideFundsNote,
  owedByMonth,
  payerOptions,
  payersFor,
  paysFromFunds,
} from "@/lib/finance/boss";
import type { AccountOption } from "@/lib/finance/types";

const accounts: AccountOption[] = [
  { id: "cash", name: "Quỹ tiền mặt", kind: "cash" },
  { id: "bank", name: "Ngân hàng", kind: "bank" },
  { id: "owed", name: "Sếp trả cuối tháng", kind: "clearing" },
  { id: "settled", name: "Sếp đã trả", kind: "clearing" },
];
const spent = (entry_date: string, department: string, amount: number) => ({
  entry_date,
  department,
  amount,
});

describe("what the boss pays back (FR-F30)", () => {
  it("only the restaurant has funds", () => {
    expect(paysFromFunds("Nhà hàng")).toBe(true);
    for (const name of ["Vườn", "Ao tôm", "Nuôi gà", "Buồng phòng"]) {
      expect(paysFromFunds(name)).toBe(false);
    }
  });

  it("is offered first, also before it is on the list", () => {
    expect(payerOptions(accounts)).toEqual([
      { value: "owed", label: "Sếp trả cuối tháng" },
      { value: "cash", label: "Quỹ tiền mặt" },
      { value: "bank", label: "Ngân hàng" },
    ]);
    expect(payerOptions(accounts.slice(0, 2))[0].value).toBe("boss");
  });

  it("offers 'đã trả' only to a record that has it", () => {
    const ids = (current?: string) =>
      payersFor(accounts, current).map(({ id }) => id);
    expect(ids()).toEqual(["cash", "bank", "owed"]);
    expect(ids("settled")).toEqual(["cash", "bank", "owed", "settled"]);
  });

  it("adds up every month, area and department", () => {
    expect(
      owedByMonth([
        { ...spent("2026-11-30", "Vườn", 5), book: "garden" },
        { ...spent("2026-12-01", "Nuôi gà", 10), book: "poultry" },
        { ...spent("2026-12-02", "Ao tôm", 40), book: "fish" },
        { ...spent("2026-12-31", "Nuôi vịt", 20), book: "poultry" },
        { ...spent("2026-12-31", "Nuôi gà", 5), book: "poultry" },
      ]),
    ).toEqual([
      {
        book: "fish",
        month: "2026-12",
        total: 40,
        count: 1,
        departments: [{ name: "Ao tôm", total: 40 }],
      },
      {
        book: "poultry",
        month: "2026-12",
        total: 35,
        count: 3,
        departments: [
          { name: "Nuôi vịt", total: 20 },
          { name: "Nuôi gà", total: 15 },
        ],
      },
      {
        book: "garden",
        month: "2026-11",
        total: 5,
        count: 1,
        departments: [{ name: "Vườn", total: 5 }],
      },
    ]);
    expect(owedByMonth([])).toEqual([]);
  });

  it("says why the funds do not add up to all expenses", () => {
    const entry = (account: string, amount: number, kind = "expense") => ({
      ...spent("2026-12-01", "Vườn", amount),
      account,
      kind,
    });
    const beside = besideFunds([
      entry("Quỹ tiền mặt", 1),
      entry("Sếp trả cuối tháng", 600_000),
      entry("Sếp đã trả", 100_000),
      entry("Quỹ tiền mặt", 5, "income"),
    ]);
    expect(beside).toEqual([{ name: "Vườn", total: 700_000 }]);
    expect(besideFundsNote(beside)?.replace(/\s/g, " ")).toBe(
      "Không tính vào quỹ: 700.000 ₫ các bộ phận đã chi, sếp trả cuối tháng (Vườn 700.000 ₫).",
    );
    expect(besideFundsNote([])).toBeNull();
  });
});
