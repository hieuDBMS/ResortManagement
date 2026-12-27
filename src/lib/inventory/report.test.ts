// @vitest-environment node

import { describe, expect, it } from "vitest";
import writeXlsxFile from "write-excel-file/node";

import {
  closingByCategory,
  periodStock,
  reportLines,
  reportTotals,
  usageBars,
  type StockMove,
} from "@/lib/inventory/report";
import type { ReportRow } from "@/lib/inventory/types";
import { stockSheets } from "@/lib/inventory/workbook";
import { BEER, MILK, RECEIPT, STOCK, TOWEL } from "@/test/inventory-fixtures";

const row = (item_id: string, values: Partial<ReportRow>): ReportRow => ({
  item_id,
  opening_quantity: 0,
  opening_value: 0,
  in_quantity: 0,
  in_value: 0,
  out_quantity: 0,
  out_value: 0,
  closing_quantity: 0,
  closing_value: 0,
  ...values,
});
const ROWS = [
  row(MILK.id, { in_quantity: 12.5, in_value: 360, closing_value: 360 }),
  row(BEER.id, {
    opening_quantity: 50,
    opening_value: 500,
    out_quantity: 10,
    out_value: 100,
    closing_quantity: 40,
    closing_value: 400,
  }),
];
const LINES = reportLines(ROWS, STOCK.items);

describe("stock report (FR-I09)", () => {
  it("orders the items by category and name", () => {
    expect(LINES.map((line) => [line.name, line.unit])).toEqual([
      ["Bia Huda", "lon"],
      ["Sữa tươi", "hộp"],
    ]);
  });

  it("adds up the values", () => {
    expect(reportTotals(ROWS)).toEqual({
      opening: 500,
      received: 360,
      issued: 100,
      closing: 760,
    });
  });

  it("groups usage by department, and losses by reason", () => {
    expect(
      usageBars([
        { reason: "use", department: "Bếp", value: 100 },
        { reason: "damaged", department: "Bếp", value: 30 },
        { reason: "damaged", department: null, value: 20 },
        { reason: "use", department: "Bar", value: 0 },
      ]),
    ).toEqual([
      { label: "Bếp", value: 100 },
      { label: "Hư hỏng", value: 50 },
    ]);
    expect(closingByCategory(LINES)[0]).toEqual({
      label: "Đồ uống",
      value: 400,
    });
  });
});

describe("the stock of a day or a week (FR-D12)", () => {
  const move = (
    item_id: string,
    date: string,
    type: StockMove["type"],
    reason: string | null,
    quantity: number,
  ): StockMove => ({ item_id, date, type, reason, quantity });
  const WEEK = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"];
  const stock = periodStock({
    rows: [
      row(BEER.id, {
        opening_quantity: 50,
        in_quantity: 24,
        out_quantity: 15,
        closing_quantity: 59,
      }),
      row(MILK.id, { in_quantity: 12.5, out_quantity: 12.5 }),
    ],
    before: [
      row(BEER.id, { in_quantity: 80, out_quantity: 21, closing_quantity: 59 }),
      row(MILK.id, { in_quantity: 12.5, out_quantity: 12.5 }),
      row(TOWEL.id, { in_quantity: 4, out_quantity: 4 }),
    ],
    items: STOCK.items,
    moves: [
      move(BEER.id, "2026-12-21", "issue", "sale", -8),
      move(BEER.id, "2026-12-22", "receipt", "purchase", 24),
      move(BEER.id, "2026-12-22", "issue", "sale", -5),
      move(BEER.id, "2026-12-22", "count", null, -2),
      move(MILK.id, "2026-12-22", "receipt", "other", 12.5),
      move(MILK.id, "2026-12-23", "issue", "other", -12.5),
    ],
    start: "2026-12-01",
    days: WEEK,
    today: "2026-12-23",
  });
  const line = (id: string) =>
    stock.lines.find(({ item_id }) => item_id === id)!;

  it("says what was left every evening, and nothing of days to come", () => {
    expect(line(BEER.id).evenings).toEqual([42, 59, 59, null]);
    // The last evening is the balance of the stock itself.
    expect(line(BEER.id).evenings[2]).toBe(line(BEER.id).closing_quantity);
    // Before an item came, there is no figure rather than nothing left.
    expect(line(MILK.id).evenings).toEqual([null, 12.5, 0, null]);
  });

  it("adds up why goods came and went", () => {
    expect(line(BEER.id).why).toBe("Mua hàng 24, Bán hàng 13, Kiểm kê −2");
    expect(line(MILK.id).why).toBe("Nhập khác 12,5, Xuất khác 12,5");
    expect(line(BEER.id).packs).toBe("2 thùng 11 lon");
    expect(line(MILK.id).packs).toBe("");
  });

  it("keeps what has run out, but not an item that is no longer used", () => {
    expect(line(TOWEL.id)).toMatchObject({
      closing_quantity: 0,
      evenings: [0, 0, 0, null],
    });
    const { lines } = periodStock({
      rows: [],
      before: [row(TOWEL.id, { in_quantity: 4, out_quantity: 4 })],
      items: [{ ...TOWEL, is_active: false }],
      moves: [],
      start: "2026-12-01",
      days: WEEK,
      today: "2026-12-23",
    });
    expect(lines).toEqual([]);
  });
});

describe("stockSheets", () => {
  const sheets = stockSheets({
    title: "Tháng 12/2026",
    warehouse: "Tất cả kho",
    from: "2026-12-01",
    to: "2026-12-31",
    lines: LINES,
    documents: [
      RECEIPT,
      { ...RECEIPT, id: "x", number: "NK-2612-0009", void_reason: "nhầm" },
    ],
  });
  type Cell = { value?: unknown; format?: string } | null | undefined;
  const values = (index: number) =>
    sheets[index].data.map((r) => (r as Cell[]).map((cell) => cell?.value));

  it("has a subtotal per category and one total", () => {
    const report = values(0);
    expect(report.find((r) => r[1] === "Đồ uống")?.[10]).toBe(400);
    expect(report.at(-1)?.[1]).toBe("Tổng cộng");
    expect(report.at(-1)?.[10]).toBe(760);
  });

  it("shows decimals only where there are any (Excel writes 50 as '50.')", () => {
    const cells = sheets[0].data.flat() as Cell[];
    expect(cells.find((c) => c?.value === 12.5)?.format).toContain(".###");
    expect(cells.find((c) => c?.value === 50)?.format).not.toContain(".");
  });

  it("lists the lines of documents, without cancelled ones", () => {
    const detail = values(1).slice(4);
    expect(detail).toHaveLength(2);
    expect(detail[0]).toContain("NK-2612-0001");
    expect(detail[1][13]).toEqual(new Date("2026-12-31T00:00:00Z"));
  });

  it("becomes a file", async () => {
    const file = await writeXlsxFile(sheets).toBuffer();
    expect(file.subarray(0, 2).toString()).toBe("PK");
  });
});
