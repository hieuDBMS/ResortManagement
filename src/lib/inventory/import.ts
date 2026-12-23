import { isIsoDate } from "@/lib/finance/period";
import { parseVND } from "@/lib/format";
import type { DraftLine } from "@/lib/inventory/document-draft";
import { MAX_PLAIN_LINES } from "@/lib/inventory/forms";
import {
  parseStockQuantity,
  quantityInput,
  unitsOf,
} from "@/lib/inventory/stock";
import type { Item, ItemCategory, ItemUnit } from "@/lib/inventory/types";
import { newRequestId } from "@/lib/request-id";
import { searchText } from "@/lib/search";

/**
 * Items, with the goods that are there, from an Excel file (FR-I14). Every row is
 * checked and shown first. New items are added together; quantities then fill a
 * goods receipt, which the manager checks and saves like any other.
 */

export const MAX_IMPORT_ROWS = 500;

/** Titles of the columns; a file may have them in any order. */
export const IMPORT_COLUMNS = {
  name: { title: "Tên mặt hàng", hint: "Bắt buộc", width: 32 },
  category: {
    title: "Nhóm hàng",
    hint: "Đúng tên nhóm đã có. Để trống là nhóm Khác",
    width: 22,
  },
  base_unit: {
    title: "Đơn vị gốc",
    hint: "Đơn vị nhỏ nhất khi xuất dùng: lon, kg, cái. Bắt buộc với hàng mới",
    width: 13,
  },
  sku: { title: "Mã hàng", hint: "Để trống để tự đánh số", width: 13 },
  min_stock: {
    title: "Tồn tối thiểu",
    hint: "Theo đơn vị gốc. Để trống là không theo dõi",
    width: 14,
  },
  track_expiry: {
    title: "Theo dõi hạn",
    hint: "Ghi Có nếu hàng có hạn sử dụng",
    width: 14,
  },
  buy_unit: { title: "Đơn vị mua", hint: "Ví dụ: thùng", width: 13 },
  factor: {
    title: "Số lượng quy đổi",
    hint: "Một đơn vị mua bằng bao nhiêu đơn vị gốc, ví dụ: 24",
    width: 17,
  },
  quantity: {
    title: "Số lượng nhập",
    hint: "Số hàng đang có, hoặc vừa mua. Để trống nếu chỉ thêm mặt hàng",
    width: 15,
  },
  unit: {
    title: "Đơn vị nhập",
    hint: "Đơn vị của số lượng nhập. Để trống là đơn vị gốc",
    width: 13,
  },
  amount: {
    title: "Thành tiền",
    hint: "Tổng tiền của dòng, bằng đồng",
    width: 15,
  },
  expiry_date: {
    title: "Hạn sử dụng",
    hint: "Ngày/tháng/năm. Bắt buộc với hàng theo dõi hạn có số lượng nhập",
    width: 14,
  },
  lot_no: { title: "Số lô", hint: "Nếu có", width: 12 },
} as const;

type Column = keyof typeof IMPORT_COLUMNS;
type Cell = (column: Column) => unknown;

export type NewItem = {
  id: string;
  name: string;
  sku: string;
  category_id: string;
  base_unit: string;
  units: ItemUnit[];
  min_stock: number;
  track_expiry: boolean;
};

export type ImportRow = {
  /** Row number in Excel. */
  row: number;
  name: string;
  /** The goods of the row; null without a quantity. */
  line: Omit<DraftLine, "key"> | null;
  isNew: boolean;
  /** Why the row cannot be taken. */
  problem?: string;
};

export type ImportResult =
  | { error: string; rows?: undefined; items?: undefined }
  | { error?: undefined; rows: ImportRow[]; items: NewItem[] };

const text = (value: unknown) =>
  value === null || value === undefined
    ? ""
    : String(value).normalize("NFC").replace(/\s+/g, " ").trim();
const key = (value: string) => value.normalize("NFC").toLowerCase();

/** A date cell, or "31/12/2026" typed as text; "" when empty, null when wrong. */
function readDate(value: unknown): string | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? null
      : value.toISOString().slice(0, 10);
  }
  const typed = text(value);
  if (!typed) return "";
  const parts = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(typed);
  const iso = parts
    ? `${parts[3]}-${parts[2].padStart(2, "0")}-${parts[1].padStart(2, "0")}`
    : typed;
  if (!isIsoDate(iso)) return null;
  const date = new Date(`${iso}T00:00:00Z`);
  // 31/02 would otherwise become a day in March.
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === iso
    ? iso
    : null;
}

/** Whole VND from a number or "480.000"; null when empty, NaN when wrong. */
function readMoney(value: unknown): number | null {
  if (typeof value === "number") return value >= 0 ? Math.round(value) : NaN;
  const typed = text(value).replace(/\s*(₫|đ|vnd)$/i, "");
  if (!typed) return null;
  return /^\d{1,3}([.,\s]\d{3})*$|^\d+$/.test(typed)
    ? parseVND(typed.replace(/,/g, ""))
    : NaN;
}

/** Finds the row with the titles: files often have a heading above it. */
function findColumns(cells: unknown[][]) {
  const columnOf = new Map(
    Object.entries(IMPORT_COLUMNS).map(([column, { title }]) => [
      searchText(title),
      column as Column,
    ]),
  );
  for (const [index, row] of cells.slice(0, 20).entries()) {
    const columns = new Map<Column, number>();
    row.forEach((cell, position) => {
      const column = columnOf.get(searchText(text(cell)));
      if (column && !columns.has(column)) columns.set(column, position);
    });
    if (columns.has("name") && columns.size >= 2) return { index, columns };
  }
  return null;
}

type Known = Pick<Item, "id" | "base_unit" | "units" | "track_expiry">;

/** The item of a row that is not in the catalogue, or what is wrong with it. */
function newItem(cell: Cell, categories: ItemCategory[]): NewItem | string {
  const base_unit = text(cell("base_unit"));
  if (!base_unit) return "Hàng mới cần có đơn vị gốc.";
  const wanted = text(cell("category")) || "Khác";
  const category = categories.find(
    (c) => c.is_active && key(c.name) === key(wanted),
  );
  if (!category) return `Chưa có nhóm hàng “${wanted}”.`;
  const min_stock = parseStockQuantity(text(cell("min_stock")) || "0");
  if (min_stock === null) return "Tồn tối thiểu không phải là số.";
  const unit = text(cell("buy_unit"));
  const factor = parseStockQuantity(text(cell("factor")));
  if (unit && !factor) return `Thiếu số quy đổi của “${unit}”.`;
  if (unit && key(unit) === key(base_unit)) {
    return "Đơn vị mua phải khác đơn vị gốc.";
  }
  return {
    id: newRequestId(),
    name: text(cell("name")).slice(0, 200),
    sku: text(cell("sku")).slice(0, 40),
    category_id: category.id,
    base_unit: base_unit.slice(0, 20),
    units: unit && factor ? [{ name: unit.slice(0, 20), factor }] : [],
    min_stock,
    track_expiry: /^(co|x|yes|true|1)$/.test(
      searchText(text(cell("track_expiry"))),
    ),
  };
}

/** The goods of a row, null without any, or what is wrong with them. */
function readGoods(
  cell: Cell,
  item: Known,
): Omit<DraftLine, "key"> | null | string {
  const typed = text(cell("quantity"));
  if (!typed) return null;
  const quantity = parseStockQuantity(typed, 2);
  if (quantity === null) return "Số lượng nhập phải là số, tối đa 2 số lẻ.";
  if (quantity === 0) return null;
  const wanted = text(cell("unit")) || item.base_unit;
  const unit = unitsOf(item).find((u) => key(u.name) === key(wanted));
  if (!unit) return `Mặt hàng không có đơn vị “${wanted}”.`;
  const amount = readMoney(cell("amount"));
  if (Number.isNaN(amount)) return "Thành tiền không phải là số.";
  const expiry_date = readDate(cell("expiry_date"));
  if (expiry_date === null) return "Hạn sử dụng không đúng (ngày/tháng/năm).";
  if (item.track_expiry && !expiry_date) return "Thiếu hạn sử dụng.";
  return {
    item_id: item.id,
    unit: unit.name,
    quantity: quantityInput(quantity),
    unit_price: null,
    amount,
    lot_no: text(cell("lot_no")).slice(0, 60),
    expiry_date,
  };
}

/** Checks the cells of the first sheet. */
export function readImport(
  cells: unknown[][],
  { items, categories }: { items: Item[]; categories: ItemCategory[] },
): ImportResult {
  const head = findColumns(cells);
  if (!head) {
    return {
      error:
        "Không thấy dòng tiêu đề có cột “Tên mặt hàng”. Hãy dùng file mẫu.",
    };
  }
  const body = cells
    .map((row, index) => ({ row, number: index + 1 }))
    .slice(head.index + 1)
    .filter(({ row }) => row.some((cell) => text(cell) !== ""));
  if (body.length === 0) return { error: "File chưa có mặt hàng nào." };
  if (body.length > MAX_IMPORT_ROWS) {
    return {
      error: `File có ${body.length} dòng. Mỗi lần nhập tối đa ${MAX_IMPORT_ROWS} dòng.`,
    };
  }

  const byName = new Map<string, Known>(
    items.map((item) => [key(item.name), item]),
  );
  const bySku = new Map<string, Known>(
    items.map((item) => [key(item.sku), item]),
  );
  const inactive = new Set(
    items.filter((item) => !item.is_active).map((item) => item.id),
  );
  const added: NewItem[] = [];

  const rows = body.map(({ row, number }): ImportRow => {
    const cell: Cell = (column) => row[head.columns.get(column) ?? -1];
    const name = text(cell("name"));
    const sku = text(cell("sku"));
    const bad = (problem: string): ImportRow => ({
      row: number,
      name: name || "(không có tên)",
      line: null,
      isNew: false,
      problem,
    });
    if (!name) return bad("Thiếu tên mặt hàng.");

    const known = byName.get(key(name));
    const owner = sku ? bySku.get(key(sku)) : undefined;
    if (owner && owner !== known) {
      return bad(`Mã “${sku}” đang là của mặt hàng khác.`);
    }
    if (known && inactive.has(known.id)) return bad("Mặt hàng đã ngừng dùng.");
    const item = known ?? newItem(cell, categories);
    if (typeof item === "string") return bad(item);
    const line = readGoods(cell, item);
    if (typeof line === "string") return bad(line);
    // Only now: a row with a mistake adds nothing at all.
    if (!known) {
      added.push(item as NewItem);
      byName.set(key(name), item);
      if (sku) bySku.set(key(sku), item);
    }
    return { row: number, name, line, isNew: !known };
  });

  const lines = rows.filter((row) => row.line).length;
  if (lines > MAX_PLAIN_LINES) {
    return {
      error: `File có ${lines} dòng có số lượng. Mỗi phiếu nhập tối đa ${MAX_PLAIN_LINES} dòng, hãy chia thành nhiều file.`,
    };
  }
  return { rows, items: added };
}

/** The goods of the file as the lines of a receipt. */
export const importedLines = (rows: ImportRow[]): DraftLine[] =>
  rows.flatMap(({ line }, key) => (line ? [{ ...line, key }] : []));
