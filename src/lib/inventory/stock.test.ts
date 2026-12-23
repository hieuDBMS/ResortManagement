import { describe, expect, it } from "vitest";

import {
  expiryState,
  expiryText,
  factorOf,
  formatDifference,
  formatStock,
  inLargestUnit,
  parseStockQuantity,
  stockRows,
  stockStatus,
} from "@/lib/inventory/stock";
import { matchesSearch } from "@/lib/search";
import { BEER, KITCHEN, MILK, STOCK, TODAY } from "@/test/inventory-fixtures";

const rowOf = (name: string, stock = STOCK, warehouse?: string) =>
  stockRows(stock, TODAY, warehouse).find((row) => row.item.name === name);

describe("quantities", () => {
  it("reads what people type, with a comma or a point", () => {
    expect(parseStockQuantity("1,5")).toBe(1.5);
    expect(parseStockQuantity(" 2.125 ")).toBe(2.125);
    expect(parseStockQuantity("0")).toBe(0);
  });

  it("refuses anything else", () => {
    for (const text of ["", "-1", "1,2345", "a", "1.000.000", "1000001"]) {
      expect(parseStockQuantity(text), text).toBeNull();
    }
    expect(parseStockQuantity("1,125", 2)).toBeNull();
  });

  it("writes them with their unit", () => {
    expect(formatStock(1234.5, "kg")).toBe("1.234,5 kg");
    expect(formatDifference(-3, "lon")).toBe("−3 lon");
    expect(formatDifference(3)).toBe("+3");
    expect(formatDifference(0, "lon")).toBe("0 lon");
  });

  it("converts to the purchase unit, whatever the capitals", () => {
    expect(factorOf(BEER, "Thùng")).toBe(24);
    expect(inLargestUnit(50, BEER)).toBe("2 thùng 2 lon");
    expect(inLargestUnit(48, BEER)).toBe("2 thùng");
    expect(inLargestUnit(5, BEER)).toBeNull();
    expect(inLargestUnit(50, MILK)).toBeNull();
  });
});

describe("expiry", () => {
  it("warns 30 days ahead, and counts the last day as still good", () => {
    expect(expiryState("2026-12-20", TODAY)).toBe("expired");
    expect(expiryState(TODAY, TODAY)).toBe("soon");
    expect(expiryState("2027-01-20", TODAY)).toBe("soon");
    expect(expiryState("2027-01-21", TODAY)).toBeNull();
    expect(expiryState(null, TODAY)).toBeNull();
  });

  it("says it in words", () => {
    expect(expiryText("2026-12-18", TODAY)).toBe("Hết hạn 3 ngày trước");
    expect(expiryText(TODAY, TODAY)).toBe("Hết hạn hôm nay");
    expect(expiryText("2026-12-31", TODAY)).toBe("Còn 10 ngày");
  });
});

describe("stockRows", () => {
  it("adds up all warehouses and compares them with the minimum", () => {
    const beer = rowOf("Bia Huda")!;
    expect(beer).toMatchObject({
      quantity: 40,
      value: 400_000,
      averageCost: 10_000,
      level: "low",
      short: true,
    });
    expect(stockStatus(beer).label).toBe("Sắp hết");
  });

  it("shows one warehouse, but judges the minimum on all of them", () => {
    expect(rowOf("Bia Huda", STOCK, KITCHEN)).toMatchObject({
      quantity: 10,
      total: 40,
      level: "low",
    });
    expect(rowOf("Sữa tươi", STOCK, KITCHEN)).toBeUndefined();
  });

  it("puts the lot that expires first on top", () => {
    const milk = rowOf("Sữa tươi")!;
    expect(milk.lots.map((lot) => lot.lot_no)).toEqual(["A1", "B2"]);
    expect(milk.expiry).toBe("soon");
    expect(stockStatus(milk).label).toBe("Sắp hết hạn");
  });

  it("does not ask to buy an item that nobody watches or uses any more", () => {
    expect(stockStatus(rowOf("Khăn tắm")!).label).toBe("Chưa có hàng");
    const retired = {
      ...STOCK,
      items: STOCK.items.map((i) => ({ ...i, is_active: false })),
    };
    expect(rowOf("Khăn tắm", retired)).toBeUndefined();
    // Goods that are left are still shown.
    expect(rowOf("Bia Huda", retired)).toMatchObject({ short: false });
  });
});

it("finds items without accents and in any word order", () => {
  expect(matchesSearch("Nước suối Đảnh Thạnh", "danh nuoc")).toBe(true);
  expect(matchesSearch("Nước suối", "bia")).toBe(false);
  expect(matchesSearch("Nước suối", " ")).toBe(true);
});
