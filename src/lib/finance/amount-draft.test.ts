import { describe, expect, it } from "vitest";

import {
  amountOf,
  blankItem,
  finishedItems,
  isUnsettled,
  itemsOf,
  startAmount,
  switchWay,
  toDraftItems,
  type AmountDraft,
} from "@/lib/finance/amount-draft";

const water = { name: "Nước suối", quantity: 3, unit: "", unit_price: 15_000 };
const tea = { name: "Trà đá", quantity: 1, unit: "", unit_price: 0 };

describe("startAmount", () => {
  it("starts a new record with one empty line", () => {
    const draft = startAmount({});
    expect(draft).toMatchObject({ itemized: true, items: [{ name: "" }] });
    expect(itemsOf(draft)).toEqual([]);
    expect(isUnsettled(draft)).toBe(false);
  });

  it("keeps a record with only a total that way", () => {
    const draft = startAmount({ id: "i1", amount: 500_000, items: [] });
    expect(draft).toMatchObject({ itemized: false, total: 500_000 });
    expect(itemsOf(draft)).toBeUndefined();
  });

  it("holds a receipt's items against what was paid, not those of a saved record", () => {
    const amount = 50_000;
    expect(isUnsettled(startAmount({ amount, items: [water] }))).toBe(true);
    expect(isUnsettled(startAmount({ amount: 45_000, items: [water] }))).toBe(
      false,
    );
    // Changing a price is meant to change the total of a saved list.
    const saved = startAmount({ id: "i1", amount, items: [water] });
    expect(isUnsettled(saved)).toBe(false);
    expect(amountOf(saved)).toBe(45_000);
  });
});

describe("switchWay", () => {
  const typed: AmountDraft = {
    ...startAmount({}),
    items: toDraftItems([water, tea]),
  };

  it("carries the total over, and brings the list back untouched", () => {
    const total = switchWay(typed);
    expect(total).toMatchObject({ itemized: false, total: 45_000 });
    const back = switchWay(total);
    expect(back.items).toBe(typed.items);
    expect(isUnsettled(back)).toBe(false);
  });

  it("asks a list for the total that was typed", () => {
    const back = switchWay({ ...switchWay(typed), total: 60_000 });
    expect(isUnsettled(back)).toBe(true);
    expect(back.expected).toBe(60_000);
  });

  it("starts an empty list with what the record was for, never a typed one", () => {
    const old = startAmount({ id: "i1", amount: 45_000, items: [] });
    expect(itemsOf(switchWay(old, [water]))).toEqual([water]);
    expect(switchWay(switchWay(typed), [water]).items).toHaveLength(2);
    expect(switchWay(old).items).toHaveLength(1);
  });
});

it("counts an item as finished once it has a name, a number and a price", () => {
  const [draft] = toDraftItems([water]);
  expect(finishedItems([draft])).toEqual([water]);
  // Free is a price, too.
  expect(finishedItems(toDraftItems([tea]))).toEqual([tea]);
  for (const missing of [
    { name: " " },
    { quantity: "" },
    { unit_price: null },
  ]) {
    expect(finishedItems([{ ...draft, ...missing }])).toEqual([]);
  }
  expect(finishedItems([blankItem()])).toEqual([]);
});
