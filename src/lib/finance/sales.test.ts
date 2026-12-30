import { describe, expect, it } from "vitest";

import type { LineItem } from "@/lib/finance/items";
import {
  describeSale,
  itemsOfNote,
  knownItems,
  saleExample,
  soldByWeight,
  suggestItems,
  withKnownNames,
} from "@/lib/finance/sales";

const item = (name: string, unit_price: number, unit = "", quantity = 1) => ({
  name,
  quantity,
  unit,
  unit_price,
});
describe("soldByWeight (FR-F29)", () => {
  const row = (unit: string, quantity: number, amount: number) => ({
    unit,
    quantity,
    amount,
  });

  it("adds up the kilos and what one of them brought", () => {
    const sold = [
      row("kg", 100.1, 3_000_000),
      row("KG", 50.2, 1_509_000),
      // Neither baskets nor a discount weigh anything.
      row("rổ", 3, 90_000),
      row("kg", 1, -500_000),
    ];
    expect(soldByWeight(sold)).toEqual({ kg: 150.3, average: 30_000 });
  });

  it("has no price while nothing was weighed", () => {
    expect(soldByWeight([row("", 1, 5_000)])).toEqual({ kg: 0, average: null });
  });
});

const MENU = [
  { name: "Lẩu cá lăng", price: 550_000 },
  { name: "Cá lăng kho tộ", price: 280_000 },
  { name: "Cá basa kho tộ", price: 150_000 },
  { name: "Cà phê sữa", price: 35_000 },
];

describe("what is known to sell at which price (FR-F25)", () => {
  it("takes the menu first, then the latest price of what else was sold", () => {
    const known = knownItems(MENU, [
      { items: [item("Phòng VIP 2", 900_000, "đêm"), item("Giảm giá", -5)] },
      { items: [item("phòng vip 2", 800_000, "đêm"), item("LẨU CÁ LĂNG", 1)] },
    ]);
    expect(known.slice(MENU.length)).toEqual([
      { name: "Phòng VIP 2", unit: "đêm", unit_price: 900_000 },
    ]);
    expect(known[0]).toEqual({
      name: "Lẩu cá lăng",
      unit: "",
      unit_price: 550_000,
    });
  });

  const names = (typed: string) =>
    suggestItems(knownItems(MENU, []), typed).map(({ name }) => name);

  it("finds a dish without accents, names that start so first", () => {
    expect(names("ca lang")).toEqual(["Cá lăng kho tộ", "Lẩu cá lăng"]);
    expect(names("kho to")).toEqual(["Cá lăng kho tộ", "Cá basa kho tộ"]);
    expect(names("Cà")).toHaveLength(4);
  });

  it("offers nothing for an empty field or a name nobody knows", () => {
    expect(names("  ")).toEqual([]);
    expect(names("pizza")).toEqual([]);
  });

  it("offers a handful, not the whole menu", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({
      name: `Gỏi số ${i}`,
      price: 1,
    }));
    expect(suggestItems(knownItems(many, []), "goi")).toHaveLength(6);
  });
});

describe("itemsOfNote", () => {
  const known = knownItems(MENU, []);

  it("reads the dishes of an older description, with the prices of the menu", () => {
    expect(
      itemsOfNote(
        "Thanh toán hóa đơn nhà hàng · Ghi chú: lẩu cá lăng, bia tiger x12, tôm x1,5, gạo x1.200 · Khách lẻ · CT 130015",
        known,
      ),
    ).toEqual([
      { name: "Lẩu cá lăng", quantity: 1, unit: "", unit_price: 550_000 },
      { name: "Bia tiger", quantity: 12, unit: "", unit_price: null },
      { name: "Tôm", quantity: 1.5, unit: "", unit_price: null },
      { name: "Gạo", quantity: 1200, unit: "", unit_price: null },
    ]);
  });

  it("finds nothing in other descriptions", () => {
    for (const text of ["", "Phòng 101 · Lan", "Không có Ghi chú: gì cả"]) {
      expect(itemsOfNote(text, known), text).toEqual([]);
    }
  });
});

describe("names read from a photo", () => {
  const known = [
    item("Bánh canh gà", 45_000),
    item("Cánh gà chiên", 180_000),
    item("Bún cá", 50_000),
    item("Bún cà", 50_000),
  ];
  const names = (...items: LineItem[]) =>
    withKnownNames(items, known).map(({ name }) => name);

  it("gets the accents of a known dish with the same price", () => {
    expect(
      names(item("Banh canh gà", 45_000), item("Canh  gà chiên", 180_000)),
    ).toEqual(["Bánh canh gà", "Cánh gà chiên"]);
  });

  it("stays as it was read when that would be a guess", () => {
    const read = [
      item("Banh canh gà", 60_000), // another price
      item("Bun ca", 50_000), // two dishes are called that
      item("Gỏi bò", 160_000), // unknown
      item("bánh canh gà", 45_000), // right already
    ];
    expect(names(...read)).toEqual(read.map(({ name }) => name));
  });
});

describe("an income that nobody describes", () => {
  it("is a restaurant bill, or called by what was sold", () => {
    const items = [item("Tôm thẻ", 180_000, "kg"), item("Giảm giá", -5)];
    expect(describeSale("Nhà hàng", items)).toBe("Thanh toán hóa đơn nhà hàng");
    expect(describeSale("Bán tôm", items)).toBe("Tôm thẻ");
    expect(
      describeSale(
        "",
        ["A", "B", "A", "C", "D", "E"].map((n) => item(n, 1)),
      ),
    ).toBe("A, B, C và 2 món khác");
    // Nothing typed yet: a description is needed after all.
    expect(describeSale("Bán tôm", [])).toBe("");
  });

  it("shows an example that fits the source", () => {
    expect(saleExample("Tiền phòng").unit).toBe("đêm");
    expect(saleExample("Bán tôm")).toEqual({ name: "Tôm", unit: "kg" });
    expect(saleExample("Nhà hàng").unit).toBe("phần");
  });
});
