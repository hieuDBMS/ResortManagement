import { describe, expect, it } from "vitest";

import {
  formatPriceLine,
  formatQuantity,
  goodsOf,
  itemAmount,
  itemKey,
  itemsTotal,
  MAX_ITEMS,
  parseItems,
  parseQuantity,
  priceFromAmount,
} from "@/lib/finance/items";

const item = { name: "Mực", quantity: 2, unit: "con", unit_price: 20_000 };
const parse = (...items: unknown[]) => parseItems(JSON.stringify(items));

describe("item math (FR-E06)", () => {
  it.each([
    [2, 20_000, 40_000],
    [0.5, 35_000, 17_500],
    [1.15, 10, 12], // 11.5, which floating point would make 11.499…
    [1.15, -10, -12], // the database rounds away from zero too
    [1, 0, 0],
    [0.01, 1, 0],
  ])("%s × %s = %s", (quantity, unit_price, amount) => {
    expect(itemAmount({ quantity, unit_price })).toBe(amount);
  });

  it("adds up the sample page of the purchase book", () => {
    const prices = [14, 14, 10, 40, 40, 35, 10, 20, 14, 5, 15];
    const items = prices.map((price) => ({
      ...item,
      quantity: 1,
      unit_price: price * 1000,
    }));
    expect(itemsTotal([...items, item])).toBe(257_000);
    expect(itemsTotal([])).toBe(0);
  });
});

describe("price from a line total (FR-E07)", () => {
  it("splits 190.000 over 6 brooms without losing anything", () => {
    const unit_price = priceFromAmount(190_000, 6);
    expect(unit_price).toBe(31_666.666667);
    expect(itemAmount({ quantity: 6, unit_price })).toBe(190_000);
    expect(itemAmount({ quantity: 6, unit_price: -unit_price })).toBe(-190_000);
    const broom = { name: "Chổi", quantity: 6, unit: "cây", unit_price };
    expect(parse(broom)).toEqual({ items: [broom] });
  });

  it.each([3, 7, 0.35, 1.15, 12.99, 999.99, 100_000])(
    "gives the total back for quantity %s",
    (quantity) => {
      for (const amount of [1, 999, 100_000, 1_454_000, 99_999_999]) {
        const unit_price = priceFromAmount(amount, quantity);
        expect(itemAmount({ quantity, unit_price })).toBe(amount);
      }
    },
  );
});

describe("parseQuantity", () => {
  it.each([
    ["1", 1],
    ["1,5", 1.5],
    [" 0.25 ", 0.25],
    ["100000", 100_000],
  ])("reads %j", (text, value) => expect(parseQuantity(text)).toBe(value));

  it.each(["", "0", "0,00", "-1", "1,555", "1.000,5", "2kg", "1e3", "100001"])(
    "refuses %j",
    (text) => expect(parseQuantity(text)).toBeNull(),
  );
});

it("formats a quantity with its unit", () => {
  expect(formatQuantity(item)).toBe("2 con");
  expect(formatQuantity({ quantity: 1.5, unit: "" })).toBe("1,5");
});

it("says what a line total is made of (FR-F25)", () => {
  const plain = (text: string) => text.replace(/\s/g, " ");
  expect(plain(formatPriceLine(item))).toBe("2 con × 20.000 ₫");
  expect(plain(formatPriceLine({ quantity: 1, unit: "", unit_price: 0 }))).toBe(
    "1 × 0 ₫",
  );
  // One discount is its total.
  const discount = { name: "Giảm giá", quantity: 1, unit: "", unit_price: -5 };
  expect(formatPriceLine(discount)).toBe("");
  expect(goodsOf([item, discount])).toEqual([item]);
});

it("takes a name for the same whatever its capitals, never its accents", () => {
  expect(itemKey("Trà Đá ")).toBe(itemKey("trà đá".normalize("NFD")));
  expect(itemKey("Cá")).not.toBe(itemKey("Cà"));
  expect(itemKey("Tôm", "kg")).not.toBe(itemKey("Tôm", "phần"));
});

describe("parseItems", () => {
  it("trims and keeps only the known fields", () => {
    expect(parse({ ...item, name: " Mực ", unit: " con ", hack: 1 })).toEqual({
      items: [item],
    });
  });

  it.each([
    ["not json", "{"],
    ["not a list", "{}"],
    ["an empty list", "[]"],
  ])("refuses %s", (_, json) => expect(parseItems(json).error).toBeTruthy());

  it.each([
    ["no name", { ...item, name: "  " }, /Dòng 2: nhập tên món/],
    ["null", null, /Dòng 2/],
    ["no price", { ...item, unit_price: null }, /"Mực": nhập đơn giá/],
    ["a text price", { ...item, unit_price: "5" }, /đơn giá/],
    ["a huge price", { ...item, unit_price: 1e12 }, /đơn giá/],
    ["quantity 0", { ...item, quantity: 0 }, /số lượng/],
    ["a negative quantity", { ...item, quantity: -1 }, /số lượng/],
    ["three decimals", { ...item, quantity: 1.234 }, /số lượng/],
  ])("refuses an item with %s and says which", (_, bad, message) => {
    expect(parse(item, bad).error).toMatch(message);
  });

  it(`takes up to ${MAX_ITEMS} items`, () => {
    const many = (count: number) => Array.from({ length: count }, () => item);
    expect(parse(...many(MAX_ITEMS)).items).toHaveLength(MAX_ITEMS);
    expect(parse(...many(MAX_ITEMS + 1)).error).toMatch(/Tối đa/);
  });
});
