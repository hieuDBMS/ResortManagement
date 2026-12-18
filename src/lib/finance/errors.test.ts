import { describe, expect, it } from "vitest";

import {
  FINANCE_SETUP_MESSAGE,
  financeErrorMessage,
  NO_PERMISSION,
} from "@/lib/finance/errors";
import { groupDigits, parseVND } from "@/lib/format";

describe("financeErrorMessage", () => {
  it("passes through the Vietnamese messages raised by the database", () => {
    expect(
      financeErrorMessage({
        code: "P0001",
        message: "Chứng từ PT-1 đã hủy, không sửa được.",
      }),
    ).toBe("Chứng từ PT-1 đã hủy, không sửa được.");
    expect(
      financeErrorMessage({
        code: "42501",
        message: "Chỉ quản lý mới được duyệt chi.",
      }),
    ).toBe("Chỉ quản lý mới được duyệt chi.");
  });

  it("explains row level security and missing tables", () => {
    expect(
      financeErrorMessage({
        code: "42501",
        message:
          'new row violates row-level security policy for table "incomes"',
      }),
    ).toBe(NO_PERMISSION);
    expect(financeErrorMessage({ code: "PGRST205", message: "x" })).toBe(
      FINANCE_SETUP_MESSAGE,
    );
  });

  it("names the broken rule for known check constraints", () => {
    expect(
      financeErrorMessage({
        code: "23514",
        message: 'violates check constraint "expenses_paid_needs_account"',
      }),
    ).toBe("Khoản đã chi phải chọn quỹ chi tiền.");
  });
});

describe("parseVND / groupDigits", () => {
  it("reads money the way people type it", () => {
    expect(parseVND("1.250.000")).toBe(1_250_000);
    expect(parseVND("1 250 000 ₫")).toBe(1_250_000);
    expect(parseVND("1250000đ")).toBe(1_250_000);
    expect(parseVND("12,5")).toBeNull(); // a decimal mark: VND has no decimals
    expect(parseVND("")).toBeNull();
    expect(parseVND("-5")).toBeNull();
    expect(parseVND("abc")).toBeNull();
  });

  it("adds thousands separators while typing", () => {
    expect(groupDigits("1250000")).toBe("1.250.000");
    expect(groupDigits("999")).toBe("999");
    expect(groupDigits("")).toBe("");
  });
});
