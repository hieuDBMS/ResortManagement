// @vitest-environment node

import { describe, expect, it } from "vitest";
import writeXlsxFile from "write-excel-file/node";

import {
  closingByCategory,
  reportLines,
  reportTotals,
  usageBars,
} from "@/lib/inventory/report";
import type { ReportRow } from "@/lib/inventory/types";
import { stockSheets } from "@/lib/inventory/workbook";
import { BEER, MILK, RECEIPT, STOCK } from "@/test/inventory-fixtures";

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
