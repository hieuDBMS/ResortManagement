import { describe, expect, it } from "vitest";

import {
  linesTotal,
  lineAmount,
  parseExpense,
  parseIncome,
  parseIncomeParts,
} from "@/lib/finance/forms";

const ID = "6c1f8a52-0d9e-4c7b-9a51-3a8f7e2b1c40";
const ID2 = "0b2e7d14-5f3a-4e61-8c09-1d4a6b7c8e92";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("receipt line math", () => {
  it("rounds quantity × price and subtracts discounts", () => {
    expect(
      lineAmount({ kind: "room", quantity: 2, unit_price: 1_500_000 }),
    ).toBe(3_000_000);
    expect(
      lineAmount({ kind: "service", quantity: 1.5, unit_price: 333 }),
    ).toBe(500);
    expect(
      lineAmount({ kind: "discount", quantity: 1, unit_price: 200_000 }),
    ).toBe(-200_000);
    expect(
      linesTotal([
        {
          kind: "room",
          description: "P101",
          quantity: 2,
          unit_price: 1_500_000,
        },
        {
          kind: "discount",
          description: "Giảm",
          quantity: 1,
          unit_price: 200_000,
        },
      ]),
    ).toBe(2_800_000);
  });
});

describe("parseIncome (FR-F03)", () => {
  const valid = {
    income_date: "2026-12-17",
    category_id: ID,
    amount: "6.240.000",
    payment_method_id: ID,
    account_id: ID2,
    description: "Nhà hàng ca sáng",
  };

  it("reads a manual income", () => {
    expect(parseIncome(form(valid)).data).toEqual({
      id: null,
      income_date: "2026-12-17",
      category_id: ID,
      amount: 6_240_000,
      items: [],
      payment_method_id: ID,
      account_id: ID2,
      description: "Nhà hàng ca sáng",
    });
  });

  it("rejects zero, negative or non-numeric amounts", () => {
    for (const amount of ["0", "-5", "abc", "1,5"]) {
      expect(
        parseIncome(form({ ...valid, amount })).errors?.amount,
        amount,
      ).toBe("Nhập số tiền lớn hơn 0.");
    }
  });

  const tea = { name: "Trà nóng", quantity: 1, unit: "", unit_price: 30_000 };

  it("takes the amount from what was sold, never from the form (FR-F25)", () => {
    const { data } = parseIncome(
      form({ ...valid, items: JSON.stringify([tea, { ...tea, quantity: 2 }]) }),
    );
    expect(data).toMatchObject({ amount: 90_000 });
    expect(data?.items).toHaveLength(2);
    expect(parseIncome(form({ ...valid, items: "[]" })).errors).toEqual({
      items: expect.stringMatching(/ít nhất một món/),
    });
  });

  it("calls a list by the form's own words when nobody described it", () => {
    const sold = {
      ...valid,
      description: " ",
      default_description: "Thanh toán hóa đơn nhà hàng",
      items: JSON.stringify([tea]),
    };
    expect(parseIncome(form(sold)).data?.description).toBe(
      "Thanh toán hóa đơn nhà hàng",
    );
    expect(
      parseIncome(form({ ...sold, description: "Tiệc cưới" })).data
        ?.description,
    ).toBe("Tiệc cưới");
    expect(
      parseIncome(form({ ...sold, default_description: "" })).errors,
    ).toEqual({ description: "Nhập diễn giải." });
  });
});

describe("parseIncomeParts (FR-F09)", () => {
  const split = (parts: unknown, overrides: Record<string, string> = {}) => {
    const data = new FormData();
    const values = {
      income_date: "2026-12-17",
      payment_method_id: ID,
      account_id: ID2,
      parts: JSON.stringify(parts),
      ...overrides,
    };
    for (const [key, value] of Object.entries(values)) data.set(key, value);
    return data;
  };
  const room = { category_id: ID, amount: 1_625_000, description: "Thêm giờ" };
  const food = { category_id: ID2, amount: 675_000, description: "Đồ ăn" };

  it("gives one income per source with the shared date and account", () => {
    const { data } = parseIncomeParts(split([room, food]));
    const shared = {
      income_date: "2026-12-17",
      payment_method_id: ID,
      account_id: ID2,
    };
    expect(data).toEqual([
      { ...shared, ...room, items: [] },
      { ...shared, ...food, items: [] },
    ]);
  });

  it("keeps the items of each source, and says whose are wrong (FR-F25)", () => {
    const night = { name: "Phòng VIP 2", quantity: 2, unit: "đêm" };
    const items = [{ ...night, unit_price: 900_000 }];
    const stay = { category_id: ID, description: "", items };
    const { data } = parseIncomeParts(
      split([{ ...stay, default_description: "Phòng VIP 2" }, food]),
    );
    expect(data).toMatchObject([
      { amount: 1_800_000, items, description: "Phòng VIP 2" },
      { amount: 675_000, items: [], description: "Đồ ăn" },
    ]);
    expect(
      parseIncomeParts(
        split([food, { ...stay, items: [{ ...night, unit_price: null }] }]),
      ).errors?.parts,
    ).toBe('Khoản 2: "Phòng VIP 2": nhập đơn giá.');
  });

  it("names the row that is wrong", () => {
    for (const bad of [
      { ...food, category_id: "" },
      { ...food, amount: null },
      { ...food, amount: 0 },
      { ...food, description: " " },
    ]) {
      const { data, errors } = parseIncomeParts(split([room, bad]));
      expect(data).toBeUndefined();
      expect(errors?.parts).toMatch(/^Khoản 2: /);
    }
  });

  it("checks the shared fields and the number of rows", () => {
    expect(
      parseIncomeParts(split([room], { account_id: "" })).errors?.account_id,
    ).toBeTruthy();
    expect(parseIncomeParts(split([])).errors?.parts).toBeTruthy();
    expect(
      parseIncomeParts(split(null, { parts: "{bad" })).errors?.parts,
    ).toBeTruthy();
    expect(parseIncomeParts(split(Array(11).fill(room))).errors?.parts).toMatch(
      /Tối đa/,
    );
  });
});

describe("parseExpense (FR-E02, FR-E05)", () => {
  const valid = {
    expense_date: "2026-12-17",
    category_id: ID,
    department_id: ID2,
    description: "Hải sản",
    amount: "18600000",
    status: "draft",
  };

  it("reads an unpaid expense without an account, whatever the amount", () => {
    expect(parseExpense(form(valid)).data).toMatchObject({
      status: "draft",
      account_id: null,
      amount: 18_600_000,
    });
  });

  it("takes the amount from the items, never from the form (FR-E06)", () => {
    const items = [
      { name: "Mực", quantity: 2, unit: "con", unit_price: 20_000 },
      { name: "Giảm giá", quantity: 1, unit: "", unit_price: -5_000 },
    ];
    expect(
      parseExpense(
        form({ ...valid, amount: "1", items: JSON.stringify(items) }),
      ).data,
    ).toMatchObject({ amount: 35_000, items });
    expect(parseExpense(form(valid)).data?.items).toEqual([]);
  });

  it("refuses bad items and a total that is not above 0", () => {
    const errors = (items: unknown) =>
      parseExpense(form({ ...valid, items: JSON.stringify(items) })).errors;
    expect(errors([])?.items).toMatch(/ít nhất một món/);
    expect(
      errors([{ name: "Giảm", quantity: 1, unit: "", unit_price: -5 }])?.items,
    ).toMatch(/lớn hơn 0/);
    expect(
      errors([{ name: "", quantity: 1, unit: "", unit_price: 5 }]),
    ).toEqual({ items: "Dòng 1: nhập tên món." });
  });

  it("needs the paying account once paid", () => {
    expect(parseExpense(form({ ...valid, status: "paid" })).errors).toEqual({
      account_id: "Khoản đã chi phải chọn quỹ chi tiền.",
    });
  });

  it("has no approval steps and cannot be cancelled in the form", () => {
    for (const status of ["pending_approval", "approved", "rejected"]) {
      expect(parseExpense(form({ ...valid, status })).errors?.status).toBe(
        "Chọn trạng thái.",
      );
    }
    expect(
      parseExpense(form({ ...valid, status: "void" })).errors?.status,
    ).toBe("Chọn trạng thái.");
  });
});
