import { describe, expect, it } from "vitest";

import { startAmount, switchWay } from "@/lib/finance/amount-draft";
import {
  changedFields,
  movedNote,
  withCurrent,
  type IncomeValues,
} from "@/lib/finance/income-changes";

const saved: IncomeValues = {
  income_date: "2026-12-17",
  money: startAmount({ id: "i1", amount: 1_000_000, items: [] }),
  category_id: "room",
  payment_method_id: "cash",
  account_id: "fund",
  description: "Phòng 101",
};

describe("changedFields (FR-F06)", () => {
  it("names only what is different", () => {
    expect(changedFields(saved, { ...saved })).toEqual([]);
    expect(
      changedFields(saved, { ...saved, description: " Phòng 101 " }),
    ).toEqual([]);
    expect(
      changedFields(saved, {
        ...saved,
        money: { ...saved.money, total: null },
        account_id: "bank",
      }),
    ).toEqual(["amount", "account_id"]);
  });

  it("tells a list for the same amount from a new amount (FR-F25)", () => {
    const night = { name: "Phòng 101", quantity: 2, unit: "đêm" };
    const listed = switchWay(saved.money, [{ ...night, unit_price: 500_000 }]);
    expect(changedFields(saved, { ...saved, money: listed })).toEqual([
      "items",
    ]);
    // Not settled yet: the saved amount is still what counts.
    const unsettled = switchWay(saved.money, [{ ...night, unit_price: 1 }]);
    expect(changedFields(saved, { ...saved, money: unsettled })).toEqual([
      "items",
    ]);
    expect(
      changedFields(saved, {
        ...saved,
        money: { ...unsettled, expected: undefined },
      }),
    ).toEqual(["amount", "items"]);
  });
});

describe("withCurrent (FR-F06)", () => {
  const options = [{ id: "room", name: "Tiền phòng" }];
  it("keeps the choice of the record when it is no longer in use", () => {
    expect(withCurrent(options, "spa", "Spa")).toEqual([
      { value: "room", label: "Tiền phòng" },
      { value: "spa", label: "Spa (ngừng dùng)" },
    ]);
  });
  it("adds nothing for a choice in use or a new record", () => {
    expect(withCurrent(options, "room", "Tiền phòng")).toHaveLength(1);
    expect(withCurrent(options, undefined, undefined)).toHaveLength(1);
  });
});

describe("movedNote (FR-F06)", () => {
  it("speaks up only when the month changes", () => {
    expect(movedNote("2026-12-17", "2026-12-01")).toBe("");
    expect(movedNote("2026-12-17", "2026-11-30")).toContain("tháng 11/2026");
    expect(movedNote("2026-12-17", "2025-12-17")).toContain("tháng 12/2025");
  });
});
