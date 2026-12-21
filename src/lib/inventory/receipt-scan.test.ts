import { describe, expect, it } from "vitest";

import type { ScanResult } from "@/lib/finance/scan";
import {
  editOf,
  lineTotal,
  withoutDocument,
  type DraftLine,
} from "@/lib/inventory/document-draft";
import {
  draftFromScan,
  similarItems,
  spreadAmount,
} from "@/lib/inventory/receipt-scan";
import {
  BEER,
  KITCHEN,
  MAIN,
  MILK,
  RECEIPT,
  STOCK,
  TODAY,
  TOWEL,
} from "@/test/inventory-fixtures";

const scan = (values: Partial<ScanResult>): ScanResult => ({
  kind: "expense",
  warnings: [],
  ...values,
});
const read = (values: Partial<ScanResult>, items = STOCK.items) =>
  draftFromScan(scan(values), { items, suppliers: [] }, TODAY);
const item = (name: string, unit_price: number, quantity = 1, unit = "") => ({
  name,
  quantity,
  unit,
  unit_price,
});

describe("lines of a receipt", () => {
  it("takes an item by itself only when the name is the same", () => {
    const butter = { ...TOWEL, name: "Bơ" };
    const { lines } = read(
      { items: [item("BIA  HUDA", 10), item("Bò", 10), item("Bơ", 10)] },
      [BEER, butter],
    );
    expect(lines!.map((line) => line.item_id)).toEqual([
      BEER.id,
      "",
      butter.id,
    ]);
  });

  it("proposes items with words in common, the closest first", () => {
    const other = { ...BEER, id: "x", name: "Bia Sài Gòn" };
    expect(similarItems("bia huda lon", [other, MILK, BEER])).toEqual([
      BEER,
      other,
    ]);
    expect(similarItems("Phí giao hàng", STOCK.items)).toEqual([]);
  });

  it("does not propose items that are out of use by themselves", () => {
    const { lines } = read({ items: [item("Bia Huda", 10)] }, [
      { ...BEER, is_active: false },
    ]);
    expect(lines![0].item_id).toBe("");
  });

  it("leaves a price that was not read open", () => {
    const { lines } = read({ items: [item("Bia Huda", 0)] });
    expect(lineTotal(lines![0])).toBeNull();
  });

  it("takes a discount off the prices, to the last đồng", () => {
    const { lines, paper } = read({
      amount: 290,
      items: [
        item("A", 100),
        item("B", 100),
        item("C", 100),
        item("Giảm", -10),
      ],
    });
    expect(lines).toHaveLength(3);
    expect(lines!.reduce((sum, l) => sum + lineTotal(l)!, 0)).toBe(290);
    expect(paper!.notes[0]).toMatch(/Đã trừ giảm giá/);
  });

  it("does not spread more than there is", () => {
    const lines: DraftLine[] = read({ items: [item("A", 100)] }).lines!;
    expect(spreadAmount(lines, -101)).toBe(lines);
    expect(spreadAmount([], 10)).toEqual([]);
  });

  it("does not date the document after today", () => {
    expect(read({ date: "2026-12-30" }).doc_date).toBe(TODAY);
    expect(read({ date: "2026-12-01" }).doc_date).toBe("2026-12-01");
  });
});

describe("the stock without the document that is edited", () => {
  const quantity = (stock: typeof STOCK, id: string, warehouse = MAIN) =>
    stock.balances.find(
      (row) => row.item_id === id && row.warehouse_id === warehouse,
    )?.quantity;

  it("takes a receipt out, lots included, and leaves the stock itself alone", () => {
    const { replaces } = editOf(RECEIPT);
    const stock = withoutDocument(STOCK, replaces!);
    expect(quantity(stock, BEER.id)).toBe(-30);
    expect(stock.lots.map((lot) => lot.lot_no)).toEqual(["B2"]);
    expect(quantity(STOCK, BEER.id)).toBe(30);
    expect(STOCK.lots).toHaveLength(2);
  });

  it("puts a transfer back on both sides", () => {
    const { replaces } = editOf({
      ...RECEIPT,
      type: "transfer",
      to_warehouse_id: KITCHEN,
      lines: [{ ...RECEIPT.lines[0], base_quantity: 10 }],
    });
    const stock = withoutDocument(STOCK, replaces!);
    expect(quantity(stock, BEER.id)).toBe(40);
    expect(quantity(stock, BEER.id, KITCHEN)).toBe(0);
  });
});
