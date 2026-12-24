import { describe, expect, it } from "vitest";

import { itemsTotal } from "@/lib/finance/items";
import {
  incomeFieldsFromScan,
  normalizeScan,
  scanPrompt,
  scanSchema,
  type RawScan,
} from "@/lib/finance/scan";
import type { FinanceCatalogs } from "@/lib/finance/types";

/**
 * The bills the resort's till prints, as given for FR-F25: STT, Tên món, SL, Đơn giá,
 * Thành tiền, three of them in one photo, each with "CK" or "TM" written on it.
 */
const catalogs: FinanceCatalogs = {
  hiddenIncomeCategories: [],
  incomeCategories: [
    { id: "room", name: "Tiền phòng" },
    { id: "food", name: "Nhà hàng" },
    { id: "shrimp", name: "Bán tôm" },
  ],
  expenseCategories: [],
  departments: [],
  paymentMethods: [
    { id: "cash", name: "Tiền mặt", kind: "cash", default_account_id: "fund" },
    { id: "ck", name: "Chuyển khoản", kind: "bank", default_account_id: "vcb" },
  ],
  accounts: [
    { id: "fund", name: "Quỹ tiền mặt", kind: "cash" },
    { id: "vcb", name: "Vietcombank", kind: "bank" },
  ],
};

type Line = [name: string, quantity: number, price: number, amount: number];

const bill = (number: string, method: string, total: number, lines: Line[]) =>
  ({
    readable: true,
    document_date: "13/12/2026",
    seller_name: "",
    buyer_name: "Khách lẻ",
    document_number: number,
    room: "GROUP 1 - GROUP KHÁCH LẺ",
    handwriting: [],
    printed_total: total,
    total_amount: total,
    summary: "Ăn uống tại nhà hàng",
    category: "Nhà hàng",
    department: "",
    payment_method: method,
    lines: lines.map(([description, quantity, unit_price, amount]) => ({
      kind: "service",
      description,
      quantity,
      unit: "",
      unit_price,
      amount,
      category: "Nhà hàng",
    })),
    warnings: [],
  }) satisfies RawScan;

const BILLS = [
  bill("130015", "Chuyển khoản", 1_165_000, [
    ["nước suối", 3, 15_000, 45_000],
    ["ép thơm bưởi", 5, 35_000, 175_000],
    ["sườn nướng muối ớt", 1, 220_000, 220_000],
    ["cá basa kho tộ", 1, 150_000, 150_000],
    ["cánh gà chiên", 1, 180_000, 180_000],
    ["bò nướng sa tế", 1, 280_000, 280_000],
    ["cơm chiên trứng", 1, 90_000, 90_000],
    ["bia tiger", 1, 25_000, 25_000],
  ]),
  bill("130017", "Chuyển khoản", 1_470_000, [
    ["lẩu cá lăng", 1, 550_000, 550_000],
    ["cơm chiên tỏi trứng", 2, 90_000, 180_000],
    ["sườn kho tiêu", 1, 180_000, 180_000],
    ["cá lăng kho tộ", 1, 280_000, 280_000],
    ["bò xào ớt chuông", 1, 220_000, 220_000],
    ["Trà đá", 1, 0, 0],
    ["cafe đá", 2, 30_000, 60_000],
  ]),
  bill("130008", "Tiền mặt", 190_000, [
    ["bánh canh gà", 2, 45_000, 90_000],
    ["cafe sữa", 2, 35_000, 70_000],
    ["trà nóng", 1, 30_000, 30_000],
  ]),
];

const read = (raw: RawScan) =>
  normalizeScan(raw, "income", catalogs, "2026-12-24").data!;

describe("a restaurant bill keeps the price of every dish (FR-F25)", () => {
  it.each(BILLS)("reads bill $document_number line by line", (raw) => {
    const scan = read(raw);
    expect(scan.items).toHaveLength(raw.lines.length);
    expect(itemsTotal(scan.items!)).toBe(raw.total_amount);
    expect(scan).toMatchObject({
      date: "2026-12-13",
      amount: raw.total_amount,
      category_id: "food",
      description: `Thanh toán hóa đơn nhà hàng · Khách lẻ · CT ${raw.document_number}`,
      // Everything adds up, so there is nothing to look at again.
      warnings: [],
    });
    expect(scan.parts).toBeUndefined();
  });

  it("writes the dishes with a capital, their number and price of one", () => {
    expect(read(BILLS[0]).items!.slice(0, 2)).toEqual([
      { name: "Nước suối", quantity: 3, unit: "", unit_price: 15_000 },
      { name: "Ép thơm bưởi", quantity: 5, unit: "", unit_price: 35_000 },
    ]);
    expect(read(BILLS[2]).items!.map((item) => item.name)).toEqual([
      "Bánh canh gà",
      "Cafe sữa",
      "Trà nóng",
    ]);
  });

  it("keeps the iced tea that was free", () => {
    expect(read(BILLS[1]).items).toContainEqual({
      name: "Trà đá",
      quantity: 1,
      unit: "",
      unit_price: 0,
    });
  });

  it("goes by the CK or TM written on the bill", () => {
    expect(BILLS.map((raw) => read(raw).account_id)).toEqual([
      "vcb",
      "vcb",
      "fund",
    ]);
  });

  it("fills the form with the items", () => {
    const scan = read(BILLS[0]);
    expect(incomeFieldsFromScan(scan)).toMatchObject({
      amount: 1_165_000,
      items: scan.items,
      parts: undefined,
    });
  });
});

describe("a bill whose lines are hard to read", () => {
  const [first] = BILLS;
  const withLine = (change: Partial<(typeof first)["lines"][number]>) =>
    read({
      ...first,
      lines: first.lines.map((line, i) =>
        i === 0 ? { ...line, ...change } : line,
      ),
    });

  it("goes by the line total when a number was misread", () => {
    const { items, warnings } = withLine({ quantity: 2 });
    expect(items![0]).toMatchObject({ quantity: 2, unit_price: 22_500 });
    expect(warnings).toEqual([]);
  });

  it("works out a price that was not printed", () => {
    expect(withLine({ unit_price: 0 }).items![0].unit_price).toBe(15_000);
    expect(withLine({ amount: 0 }).items![0].unit_price).toBe(15_000);
  });

  it("says when the dishes do not add up to the total", () => {
    const { amount, items, warnings } = withLine({
      unit_price: 16_000,
      amount: 48_000,
    });
    expect(amount).toBe(1_165_000);
    expect(itemsTotal(items!)).toBe(1_168_000);
    expect(warnings.join(" ")).toMatch(/Tổng các dòng.*Kiểm tra lại/);
  });
});

it("reads kilos and nights with their unit, also a big harvest", () => {
  const sale = {
    ...bill("9", "Chuyển khoản", 90_000_000, []),
    category: "Bán tôm",
    summary: "bán tôm cho thương lái",
    lines: [
      {
        kind: "service",
        description: "tôm thẻ",
        quantity: 12_000,
        unit: "kg",
        unit_price: 7_500,
        amount: 90_000_000,
        category: "Bán tôm",
      },
    ],
  };
  expect(read(sale)).toMatchObject({
    category_id: "shrimp",
    description: "Bán tôm cho thương lái · Khách lẻ · CT 9",
    items: [
      { name: "Tôm thẻ", quantity: 12_000, unit: "kg", unit_price: 7_500 },
    ],
  });
});

it("asks for the unit, the price and the line total as printed", () => {
  const { required } = scanSchema("income", catalogs).properties.lines.items;
  expect(required).toEqual(
    expect.arrayContaining(["quantity", "unit", "unit_price", "amount"]),
  );
  const prompt = scanPrompt("income", "2026-12-24");
  expect(prompt).toMatch(/kể cả món miễn phí có giá 0/);
  expect(prompt).toMatch(/KHÔNG tự tính lại/);
});
