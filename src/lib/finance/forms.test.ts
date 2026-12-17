import { describe, expect, it } from "vitest";

import {
  invoiceTotal,
  lineAmount,
  parseExpense,
  parseIncome,
  parseInvoice,
  parseReason,
} from "@/lib/finance/forms";

const ID = "6c1f8a52-0d9e-4c7b-9a51-3a8f7e2b1c40";
const ID2 = "0b2e7d14-5f3a-4e61-8c09-1d4a6b7c8e92";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("invoice math (same formula as the database)", () => {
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
      invoiceTotal([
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

describe("parseInvoice (FR-BL03)", () => {
  const lines = (rows: unknown[]) => JSON.stringify(rows);

  it("reads the header and lines, accepting typed money", () => {
    const parsed = parseInvoice(
      form({
        issued_on: "2026-12-17",
        guest_name: " Hồ Thị Lan ",
        booking_code: "BK-1",
        lines: lines([
          {
            kind: "room",
            description: "Phòng 101",
            quantity: 2,
            unit_price: "1.500.000",
          },
        ]),
      }),
    );
    expect(parsed.errors).toBeUndefined();
    expect(parsed.data).toMatchObject({
      id: null,
      guest_name: "Hồ Thị Lan",
      lines: [{ kind: "room", quantity: 2, unit_price: 1_500_000 }],
    });
  });

  it("requires a guest, a date and at least one valid line", () => {
    const parsed = parseInvoice(form({ issued_on: "2026-02-30", lines: "[]" }));
    expect(parsed.errors).toEqual({
      issued_on: "Chọn ngày lập hóa đơn.",
      guest_name: "Nhập tên khách.",
      lines: "Thêm ít nhất một dòng.",
    });
  });

  it("names the first bad line and refuses a total of zero or less", () => {
    expect(
      parseInvoice(
        form({
          issued_on: "2026-12-17",
          guest_name: "A",
          lines: lines([
            { kind: "room", description: "x", quantity: 1, unit_price: "100" },
            { kind: "room", description: "", quantity: 1, unit_price: "100" },
          ]),
        }),
      ).errors?.lines,
    ).toBe("Dòng 2: nhập nội dung.");
    expect(
      parseInvoice(
        form({
          issued_on: "2026-12-17",
          guest_name: "A",
          lines: lines([
            {
              kind: "discount",
              description: "x",
              quantity: 1,
              unit_price: "5",
            },
          ]),
        }),
      ).errors?.lines,
    ).toBe("Tổng hóa đơn phải lớn hơn 0.");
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
      payment_method_id: ID,
      account_id: ID2,
      invoice_id: null,
      description: "Nhà hàng ca sáng",
    });
  });

  it("keeps the invoice of a payment", () => {
    expect(
      parseIncome(form({ ...valid, invoice_id: ID2 })).data?.invoice_id,
    ).toBe(ID2);
  });

  it("rejects zero, negative or non-numeric amounts", () => {
    for (const amount of ["0", "-5", "abc", "1,5"]) {
      expect(
        parseIncome(form({ ...valid, amount })).errors?.amount,
        amount,
      ).toBe("Nhập số tiền lớn hơn 0.");
    }
  });
});

describe("parseExpense (FR-E02, FR-E05)", () => {
  const valid = {
    expense_date: "2026-12-17",
    category_id: ID,
    department_id: ID2,
    description: "Hải sản",
    amount: "18600000",
    status: "pending_approval",
  };

  it("reads an expense waiting for approval without an account", () => {
    expect(parseExpense(form(valid)).data).toMatchObject({
      status: "pending_approval",
      account_id: null,
      amount: 18_600_000,
    });
  });

  it("needs the paying account once paid", () => {
    expect(parseExpense(form({ ...valid, status: "paid" })).errors).toEqual({
      account_id: "Khoản đã chi phải chọn quỹ chi tiền.",
    });
  });

  it("does not let the form set rejected or cancelled", () => {
    expect(
      parseExpense(form({ ...valid, status: "void" })).errors?.status,
    ).toBe("Chọn trạng thái.");
  });
});

describe("parseReason", () => {
  it("needs a record id and a reason of at least 3 characters", () => {
    expect(parseReason(form({ id: ID, reason: "ok" })).errors).toEqual({
      reason: "Nhập lý do (ít nhất 3 ký tự).",
    });
    expect(
      parseReason(form({ id: "x", reason: "nhập nhầm" })).errors?.form,
    ).toBeDefined();
    expect(parseReason(form({ id: ID, reason: " nhập nhầm " })).data).toEqual({
      id: ID,
      reason: "nhập nhầm",
    });
  });
});
