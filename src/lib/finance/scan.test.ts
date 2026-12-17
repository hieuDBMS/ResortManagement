import { describe, expect, it } from "vitest";

import {
  expenseFieldsFromScan,
  incomeFieldsFromScan,
  invoicePrefillFromScan,
  matchOption,
  normalizeScan,
  scanPrompt,
  scanSchema,
  type RawScan,
} from "@/lib/finance/scan";
import type { FinanceCatalogs } from "@/lib/finance/types";

const catalogs: FinanceCatalogs = {
  incomeCategories: [
    { id: "ic-room", name: "Tiền phòng" },
    { id: "ic-fb", name: "Nhà hàng" },
  ],
  expenseCategories: [
    { id: "ec-food", name: "Thực phẩm" },
    { id: "ec-power", name: "Điện, nước, gas" },
  ],
  departments: [
    { id: "d-fb", name: "Nhà hàng" },
    { id: "d-hk", name: "Buồng phòng" },
  ],
  paymentMethods: [
    {
      id: "pm-cash",
      name: "Tiền mặt",
      kind: "cash",
      default_account_id: "a-cash",
    },
    {
      id: "pm-bank",
      name: "Chuyển khoản",
      kind: "bank",
      default_account_id: "a-bank",
    },
  ],
  accounts: [
    { id: "a-cash", name: "Quỹ tiền mặt lễ tân", kind: "cash" },
    { id: "a-bank", name: "Tài khoản ngân hàng", kind: "bank" },
  ],
  approvalThreshold: 5_000_000,
};

const TODAY = "2026-12-17";

function raw(overrides: Partial<RawScan> = {}): RawScan {
  return {
    readable: true,
    document_date: "2026-12-15",
    seller_name: "Cty Hải Sản Biển Xanh",
    buyer_name: "",
    document_number: "0001234",
    total_amount: 2_450_000,
    summary: "Mua hải sản cho nhà hàng",
    category: "Thực phẩm",
    department: "Nhà hàng",
    payment_method: "Chuyển khoản",
    lines: [
      {
        kind: "service",
        description: "Tôm sú",
        quantity: 5,
        unit_price: 350_000,
      },
      {
        kind: "service",
        description: "Mực ống",
        quantity: 3,
        unit_price: 233_333,
      },
    ],
    warnings: [],
    ...overrides,
  };
}

describe("scanSchema", () => {
  it("lets the model pick only from the active catalogues, or nothing", () => {
    const schema = scanSchema("expense", catalogs);
    expect(schema.properties.category.enum).toEqual([
      "",
      "Thực phẩm",
      "Điện, nước, gas",
    ]);
    expect(schema.properties.department.enum).toEqual([
      "",
      "Nhà hàng",
      "Buồng phòng",
    ]);
    expect(schema.properties.payment_method.enum).toEqual([
      "",
      "Tiền mặt",
      "Chuyển khoản",
    ]);
    expect(schema.additionalProperties).toBe(false);
    expect(schema.required).toEqual(Object.keys(schema.properties));
  });

  it("uses income sources for an income and no departments", () => {
    const schema = scanSchema("income", catalogs);
    expect(schema.properties.category.enum).toEqual([
      "",
      "Tiền phòng",
      "Nhà hàng",
    ]);
    expect(schema.properties.department.enum).toEqual([""]);
  });

  it("has no categories for an invoice to a guest", () => {
    expect(scanSchema("invoice", catalogs).properties.category.enum).toEqual([
      "",
    ]);
  });
});

describe("scanPrompt", () => {
  it("states the date format and Vietnamese thousands separators", () => {
    const prompt = scanPrompt("expense", TODAY);
    expect(prompt).toContain("YYYY-MM-DD");
    expect(prompt).toContain("1.250.000 là 1250000");
    expect(prompt).toContain(TODAY);
  });
});

describe("matchOption", () => {
  it("ignores accents, case and spaces", () => {
    expect(matchOption(catalogs.expenseCategories, "  thuc PHAM ")).toBe(
      "ec-food",
    );
    expect(matchOption(catalogs.paymentMethods, "chuyển khoản")).toBe(
      "pm-bank",
    );
  });

  it("finds nothing for an empty or unknown name", () => {
    expect(matchOption(catalogs.expenseCategories, "")).toBeUndefined();
    expect(matchOption(catalogs.expenseCategories, "Xăng dầu")).toBeUndefined();
    expect(matchOption(catalogs.expenseCategories, 42)).toBeUndefined();
  });
});

describe("normalizeScan: expense (FR-F08)", () => {
  it("fills every field it could read and maps names to ids", () => {
    const { data } = normalizeScan(raw(), "expense", catalogs, TODAY);
    expect(data).toMatchObject({
      kind: "expense",
      date: "2026-12-15",
      amount: 2_450_000,
      supplier_name: "Cty Hải Sản Biển Xanh",
      description: "Mua hải sản cho nhà hàng · HĐ 0001234",
      category_id: "ec-food",
      department_id: "d-fb",
      payment_method_id: "pm-bank",
      account_id: "a-bank",
    });
  });

  it("warns when the lines do not add up to the total", () => {
    const { data } = normalizeScan(raw(), "expense", catalogs, TODAY);
    // 5 × 350.000 + 3 × 233.333 = 2.449.999
    expect(data?.warnings.join(" ")).toMatch(/khác tổng tiền/);
  });

  it("does not warn when the lines match", () => {
    const { data } = normalizeScan(
      raw({ total_amount: 2_449_999 }),
      "expense",
      catalogs,
      TODAY,
    );
    expect(data?.warnings).toEqual([]);
  });

  it("leaves out names that are not in the catalogues", () => {
    const { data } = normalizeScan(
      raw({ category: "Xăng dầu", department: "", payment_method: "Bitcoin" }),
      "expense",
      catalogs,
      TODAY,
    );
    expect(data?.category_id).toBeUndefined();
    expect(data?.department_id).toBeUndefined();
    expect(data?.payment_method_id).toBeUndefined();
    expect(data?.account_id).toBeUndefined();
  });

  it("uses today for a missing, impossible or far-future date and says so", () => {
    for (const document_date of [
      "2026-02-30",
      "2027-06-01",
      "15/12/2026",
      "1999-01-01",
    ]) {
      const { data } = normalizeScan(
        raw({ document_date }),
        "expense",
        catalogs,
        TODAY,
      );
      expect(data?.date).toBe(TODAY);
      expect(data?.warnings.join(" ")).toMatch(/Ngày/);
    }
    const { data } = normalizeScan(
      raw({ document_date: "" }),
      "expense",
      catalogs,
      TODAY,
    );
    expect(data?.date).toBe(TODAY);
    expect(data?.warnings).not.toContainEqual(expect.stringMatching(/Ngày/));
  });

  it("rejects an amount that is zero, negative, fractional junk or absurd", () => {
    for (const total_amount of [0, -5, 1e15]) {
      const { data } = normalizeScan(
        raw({ total_amount, lines: [] }),
        "expense",
        catalogs,
        TODAY,
      );
      expect(data).toBeUndefined();
    }
  });

  it("falls back to the sum of the lines when the total is missing", () => {
    const { data } = normalizeScan(
      raw({ total_amount: 0 }),
      "expense",
      catalogs,
      TODAY,
    );
    expect(data?.amount).toBe(2_449_999);
  });

  it("refuses a picture that is not a receipt", () => {
    expect(
      normalizeScan(raw({ readable: false }), "expense", catalogs, TODAY),
    ).toEqual({ error: expect.stringMatching(/Không đọc được/) });
    expect(normalizeScan(null, "expense", catalogs, TODAY).error).toBeTruthy();
    expect(
      normalizeScan("text", "expense", catalogs, TODAY).error,
    ).toBeTruthy();
  });

  it("keeps at most five warnings from the model, trimmed", () => {
    const { data } = normalizeScan(
      raw({
        total_amount: 2_449_999,
        warnings: [" Ảnh   mờ ", "a", "b", "c", "d", "e", "f"],
      }),
      "expense",
      catalogs,
      TODAY,
    );
    expect(data?.warnings).toEqual(["Ảnh mờ", "a", "b", "c", "d"]);
  });

  it("survives a malformed answer without throwing", () => {
    const { data } = normalizeScan(
      {
        readable: true,
        total_amount: 100_000,
        lines: [
          null,
          { kind: "weird", description: "  x ", quantity: -1, unit_price: "1" },
        ],
        warnings: "not a list",
        summary: 12,
      },
      "expense",
      catalogs,
      TODAY,
    );
    expect(data?.amount).toBe(100_000);
    expect(data?.warnings).toEqual([]);
    expect(data?.description).toBeUndefined();
  });
});

describe("normalizeScan: income", () => {
  it("maps the income source and describes the payer", () => {
    const { data } = normalizeScan(
      raw({
        category: "Nhà hàng",
        buyer_name: "Đoàn khách ABC",
        payment_method: "Tiền mặt",
        lines: [],
      }),
      "income",
      catalogs,
      TODAY,
    );
    expect(data).toMatchObject({
      category_id: "ic-fb",
      payment_method_id: "pm-cash",
      account_id: "a-cash",
      description: "Mua hải sản cho nhà hàng · Đoàn khách ABC · CT 0001234",
    });
    expect(data?.department_id).toBeUndefined();
  });
});

describe("normalizeScan: invoice", () => {
  it("keeps the lines, discounts as positive prices, and the guest", () => {
    const { data } = normalizeScan(
      raw({
        buyer_name: "Nguyễn Văn An",
        total_amount: 2_700_000,
        lines: [
          {
            kind: "room",
            description: "Phòng Deluxe 2 đêm",
            quantity: 2,
            unit_price: 1_500_000,
          },
          {
            kind: "discount",
            description: "Giảm 10%",
            quantity: 1,
            unit_price: -300_000,
          },
        ],
      }),
      "invoice",
      catalogs,
      TODAY,
    );
    expect(data?.guest_name).toBe("Nguyễn Văn An");
    expect(data?.lines).toEqual([
      {
        kind: "room",
        description: "Phòng Deluxe 2 đêm",
        quantity: 2,
        unit_price: 1_500_000,
      },
      {
        kind: "discount",
        description: "Giảm 10%",
        quantity: 1,
        unit_price: 300_000,
      },
    ]);
    expect(data?.warnings).toEqual([]);
    expect(data?.note).toBe("Theo chứng từ số 0001234 · Cty Hải Sản Biển Xanh");
  });

  it("makes one line from the total when no lines were read", () => {
    const { data } = normalizeScan(
      raw({ lines: [], total_amount: 800_000, summary: "Tiệc BBQ" }),
      "invoice",
      catalogs,
      TODAY,
    );
    expect(data?.lines).toEqual([
      {
        kind: "other",
        description: "Tiệc BBQ",
        quantity: 1,
        unit_price: 800_000,
      },
    ]);
  });

  it("drops lines without a description and caps the number of lines", () => {
    const many = Array.from({ length: 40 }, (_, i) => ({
      kind: "service",
      description: i === 0 ? "" : `Dòng ${i}`,
      quantity: 1,
      unit_price: 1000,
    }));
    const { data } = normalizeScan(
      raw({ lines: many, total_amount: 29_000 }),
      "invoice",
      catalogs,
      TODAY,
    );
    expect(data?.lines).toHaveLength(29);
    expect(data?.warnings).toEqual([]);
  });
});

describe("form defaults from a scan", () => {
  it("only sets the fields the scan found", () => {
    const { data } = normalizeScan(
      raw({ category: "", department: "", payment_method: "" }),
      "expense",
      catalogs,
      TODAY,
    );
    const fields = expenseFieldsFromScan(data!);
    expect(fields).not.toHaveProperty("category_id");
    expect(fields).not.toHaveProperty("account_id");
    expect(fields).toMatchObject({
      expense_date: "2026-12-15",
      amount: 2_450_000,
    });
    expect({ status: "paid", ...fields }.status).toBe("paid");
  });

  it("maps income and invoice fields", () => {
    const income = normalizeScan(raw(), "income", catalogs, TODAY).data!;
    expect(incomeFieldsFromScan(income)).toMatchObject({
      income_date: "2026-12-15",
      amount: 2_450_000,
    });
    const invoice = normalizeScan(
      raw({ buyer_name: "Lan" }),
      "invoice",
      catalogs,
      TODAY,
    ).data!;
    expect(invoicePrefillFromScan(invoice)).toMatchObject({
      guest_name: "Lan",
      issued_on: "2026-12-15",
    });
    expect(invoicePrefillFromScan(invoice).lines).toHaveLength(2);
  });
});
