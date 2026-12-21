import type { Item, StockData, StockDocument } from "@/lib/inventory/types";

/** A small stock for the tests of the inventory. */

export const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const MAIN = uuid(1);
export const KITCHEN = uuid(2);
const DRINKS = uuid(11);
const FOOD = uuid(12);

const item = (values: Partial<Item> & { id: string; name: string }): Item => ({
  sku: `VT-${values.id.slice(-4)}`,
  category_id: DRINKS,
  category: "Đồ uống",
  base_unit: "lon",
  units: [],
  min_stock: 0,
  track_expiry: false,
  note: null,
  is_active: true,
  ...values,
});

export const BEER = item({
  id: uuid(21),
  name: "Bia Huda",
  units: [{ name: "thùng", factor: 24 }],
  min_stock: 48,
});
export const MILK = item({
  id: uuid(22),
  name: "Sữa tươi",
  category_id: FOOD,
  category: "Thực phẩm",
  base_unit: "hộp",
  track_expiry: true,
});
export const TOWEL = item({ id: uuid(23), name: "Khăn tắm", base_unit: "cái" });

export const TODAY = "2026-12-21";

export const STOCK: StockData = {
  items: [BEER, MILK, TOWEL],
  balances: [
    { item_id: BEER.id, warehouse_id: MAIN, quantity: 30, value: 300_000 },
    { item_id: BEER.id, warehouse_id: KITCHEN, quantity: 10, value: 100_000 },
    { item_id: MILK.id, warehouse_id: MAIN, quantity: 12, value: 360_000 },
  ],
  lots: [
    {
      item_id: MILK.id,
      warehouse_id: MAIN,
      lot_no: "B2",
      expiry_date: "2027-02-01",
      quantity: 5,
    },
    {
      item_id: MILK.id,
      warehouse_id: MAIN,
      lot_no: "A1",
      expiry_date: "2026-12-31",
      quantity: 7,
    },
  ],
};

export const RECEIPT: StockDocument = {
  id: uuid(31),
  number: "NK-2612-0001",
  type: "receipt",
  doc_date: "2026-12-20",
  reason: "purchase",
  note: null,
  total_value: 960_000,
  void_reason: null,
  warehouse_id: MAIN,
  to_warehouse_id: null,
  supplier_id: uuid(41),
  department_id: null,
  warehouse: "Kho tổng",
  to_warehouse: null,
  supplier: "Đại lý Hải Âu",
  department: null,
  created_by_name: "Lan",
  expense: {
    number: "PC-2612-0001",
    amount: 960_000,
    status: "draft",
    category_id: uuid(51),
    department_id: uuid(52),
    account_id: null,
    payment_method_id: null,
  },
  lines: [
    {
      position: 1,
      item_id: BEER.id,
      item: BEER.name,
      sku: BEER.sku,
      base_unit: "lon",
      unit: "thùng",
      factor: 24,
      quantity: 2.5,
      base_quantity: 60,
      booked_quantity: null,
      value: 600_000,
      lot_no: null,
      expiry_date: null,
    },
    {
      position: 2,
      item_id: MILK.id,
      item: MILK.name,
      sku: MILK.sku,
      base_unit: "hộp",
      unit: "hộp",
      factor: 1,
      quantity: 12,
      base_quantity: 12,
      booked_quantity: null,
      value: 360_000,
      lot_no: "A1",
      expiry_date: "2026-12-31",
    },
  ],
};
