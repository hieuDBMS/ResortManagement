// @vitest-environment node
import { readSheet } from "read-excel-file/node";
import { describe, expect, it } from "vitest";
import writeXlsxFile from "write-excel-file/node";

import {
  IMPORT_COLUMNS,
  importedLines,
  readImport,
  type ImportResult,
} from "@/lib/inventory/import";
import { templateSheets } from "@/lib/inventory/import-template";
import type { ItemCategory } from "@/lib/inventory/types";
import { BEER, MILK, STOCK, uuid } from "@/test/inventory-fixtures";

const category = (id: number, name: string): ItemCategory => ({
  id: uuid(id),
  name,
  is_active: true,
  expense_category_id: null,
});
const CATALOG = {
  items: STOCK.items,
  categories: [category(11, "Đồ uống"), category(19, "Khác")],
};

type Values = Partial<Record<keyof typeof IMPORT_COLUMNS, unknown>>;
const COLUMNS = Object.keys(IMPORT_COLUMNS) as Array<
  keyof typeof IMPORT_COLUMNS
>;
const TITLES = COLUMNS.map((column) => IMPORT_COLUMNS[column].title);
const cells = (rows: Values[]) => [
  TITLES,
  ...rows.map((row) => COLUMNS.map((column) => row[column] ?? null)),
];
const read = (...rows: Values[]) => readImport(cells(rows), CATALOG);
const problems = (result: ImportResult) =>
  result.rows?.map((row) => row.problem);

describe("an Excel file of items", () => {
  it("reads the template that the app hands out", async () => {
    const file = await writeXlsxFile(templateSheets(["Đồ uống"])).toBuffer();
    const [titles] = await readSheet(file);
    expect(titles).toEqual(TITLES);
    expect(readImport([titles], CATALOG).error).toMatch(/chưa có mặt hàng/);
  });

  it("tells new items from known ones, with their goods", () => {
    const result = read(
      { name: "bia huda", quantity: 2, unit: "Thùng", amount: 480_000 },
      {
        name: "Nước suối",
        category: "đồ uống",
        base_unit: "chai",
        buy_unit: "thùng",
        factor: 24,
        min_stock: 48,
        quantity: "1,5",
        unit: "thùng",
        amount: "150.000",
      },
      { name: "Chổi", base_unit: "cái" },
    );
    expect(problems(result)).toEqual([undefined, undefined, undefined]);
    expect(result.items).toMatchObject([
      {
        name: "Nước suối",
        category_id: uuid(11),
        units: [{ name: "thùng", factor: 24 }],
        min_stock: 48,
      },
      { name: "Chổi", category_id: uuid(19), units: [] },
    ]);
    expect(importedLines(result.rows!)).toMatchObject([
      { key: 0, item_id: BEER.id, unit: "thùng", quantity: "2" },
      {
        key: 1,
        item_id: result.items![0].id,
        quantity: "1,5",
        amount: 150_000,
      },
    ]);
  });

  it("takes several lots of one new item for the same item", () => {
    const lot = { name: "Sữa chua", base_unit: "hộp", track_expiry: "Có" };
    const result = read(
      { ...lot, quantity: 5, expiry_date: new Date("2027-01-05T00:00:00Z") },
      { ...lot, quantity: 6, expiry_date: "7/1/2027" },
    );
    expect(result.items).toHaveLength(1);
    const lines = importedLines(result.rows!);
    expect(lines.map((line) => line.expiry_date)).toEqual([
      "2027-01-05",
      "2027-01-07",
    ]);
    expect(lines[0].item_id).toBe(lines[1].item_id);
    // Without a price the form asks for one.
    expect(lines[0].amount).toBeNull();
  });

  it("says what is wrong with a row, and adds nothing from it", () => {
    const result = read(
      { category: "Đồ uống" },
      { name: "A" },
      { name: "B", base_unit: "cái", category: "Đồ chơi" },
      { name: "C", base_unit: "cái", quantity: "nhiều" },
      { name: "D", base_unit: "cái", quantity: 1, unit: "thùng" },
      { name: "E", base_unit: "cái", quantity: 1, amount: "12,5" },
      { name: MILK.name, quantity: 1 },
      { name: MILK.name, quantity: 1, expiry_date: "31/02/2027" },
      { name: "F", base_unit: "cái", sku: BEER.sku },
      { name: "G", base_unit: "cái", buy_unit: "bộ" },
    );
    expect(problems(result)).toEqual([
      "Thiếu tên mặt hàng.",
      "Hàng mới cần có đơn vị gốc.",
      "Chưa có nhóm hàng “Đồ chơi”.",
      expect.stringMatching(/Số lượng nhập phải là số/),
      "Mặt hàng không có đơn vị “thùng”.",
      "Thành tiền không phải là số.",
      "Thiếu hạn sử dụng.",
      expect.stringMatching(/Hạn sử dụng không đúng/),
      expect.stringMatching(/đang là của mặt hàng khác/),
      "Thiếu số quy đổi của “bộ”.",
    ]);
    expect(result.items).toEqual([]);
  });

  it("finds the titles below a heading, in any order", () => {
    const result = readImport(
      [
        ["Danh sách kho 2026"],
        [],
        ["Đơn vị gốc", "Tên mặt hàng", "Cột khác"],
        ["cái", "Chổi", "x"],
      ],
      CATALOG,
    );
    expect(result.rows).toMatchObject([{ row: 4, name: "Chổi", isNew: true }]);
    expect(readImport([["a", "b"]], CATALOG).error).toMatch(/dòng tiêu đề/);
  });

  it("limits the size of a file", () => {
    const many = (count: number, values: Values) =>
      read(
        ...Array.from({ length: count }, (_, i) => ({
          name: `Hàng ${i}`,
          base_unit: "cái",
          ...values,
        })),
      );
    expect(many(501, {}).error).toMatch(/tối đa 500/);
    expect(many(301, { quantity: 1 }).error).toMatch(/tối đa 300/);
    expect(many(300, { quantity: 1 }).rows).toHaveLength(300);
  });
});
