import { describe, expect, it } from "vitest";

import {
  parseDocument,
  parseItem,
  parseSupplier,
  type SentDocument,
} from "@/lib/inventory/forms";
import { KITCHEN, MAIN, TODAY, uuid } from "@/test/inventory-fixtures";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("parseItem", () => {
  const valid = {
    name: " Bia Huda ",
    base_unit: "lon",
    category_id: uuid(11),
    min_stock: "48",
    units: JSON.stringify([
      { name: "thùng", factor: "24" },
      { name: "", factor: "" },
    ]),
  };

  it("takes a valid item and drops empty purchase units", () => {
    expect(parseItem(form(valid)).data).toMatchObject({
      name: "Bia Huda",
      min_stock: 48,
      units: [{ name: "thùng", factor: 24 }],
      track_expiry: false,
      is_active: true,
    });
  });

  it("names every field that is wrong", () => {
    expect(
      Object.keys(parseItem(form({ min_stock: "-1" })).errors!).sort(),
    ).toEqual(["base_unit", "category_id", "min_stock", "name"]);
  });

  it("refuses a purchase unit without a factor, or used twice", () => {
    const units = (rows: unknown) =>
      parseItem(form({ ...valid, units: JSON.stringify(rows) })).errors?.units;
    expect(units([{ name: "thùng", factor: "0" }])).toMatch(/quy đổi/);
    expect(units([{ name: "LON", factor: "2" }])).toMatch(/trùng/);
  });
});

describe("parseSupplier", () => {
  it("accepts tax codes of 10, 12 and 13 digits only", () => {
    const code = (tax_code: string) =>
      parseSupplier(form({ name: "Hải Âu", tax_code })).errors?.tax_code;
    expect(code("0312345678")).toBeUndefined();
    expect(code("0312345678-001")).toBeUndefined();
    expect(code("031234567890")).toBeUndefined();
    expect(code("123")).toMatch(/Mã số thuế/);
  });

  it("checks the email and the payment terms", () => {
    const { errors } = parseSupplier(
      form({ email: "abc", payment_terms_days: "400" }),
    );
    expect(Object.keys(errors!).sort()).toEqual([
      "email",
      "name",
      "payment_terms_days",
    ]);
  });
});

describe("parseDocument", () => {
  const receipt: SentDocument = {
    id: uuid(99),
    type: "receipt",
    doc_date: TODAY,
    warehouse_id: MAIN,
    reason: "purchase",
    lines: [
      {
        item_id: uuid(21),
        name: "Bia Huda",
        unit: "thùng",
        quantity: "2,5",
        amount: 600_000,
      },
    ],
  };
  const parse = (patch: Partial<SentDocument>) =>
    parseDocument(JSON.stringify({ ...receipt, ...patch }), TODAY);

  it("reads a receipt", () => {
    expect(parse({}).data).toMatchObject({
      warehouse_id: MAIN,
      expense: null,
      lines: [{ quantity: 2.5, amount: 600_000 }],
    });
  });

  it("refuses broken input instead of throwing", () => {
    expect(parseDocument("{", TODAY).errors).toHaveProperty("form");
    expect(parse({ type: "gift" as never }).errors).toHaveProperty("form");
    expect(parse({ lines: [null as never] }).errors).toHaveProperty("lines");
  });

  it("refuses a day after today", () => {
    expect(parse({ doc_date: "2026-12-22" }).errors).toHaveProperty("doc_date");
  });

  it("names the item of a line that is wrong", () => {
    const line = receipt.lines[0];
    const lines = (patch: object) =>
      (parse({ lines: [{ ...line, ...patch }] }).errors as { lines?: string })
        ?.lines;
    expect(lines({ quantity: "" })).toMatch(/"Bia Huda": số lượng/);
    expect(lines({ quantity: "1,234" })).toMatch(/2 số lẻ/);
    expect(lines({ amount: null })).toMatch(/nhập giá/);
    expect(lines({ amount: 0 })).toBeUndefined();
    expect(lines({ expiry_date: "2026-02-31" })).toMatch(/hạn sử dụng/);
  });

  it("needs a department for goods used, and words for another reason", () => {
    const issue = (reason: string) => parse({ type: "issue", reason }).errors;
    expect(issue("use")).toHaveProperty("department_id");
    expect(issue("other")).toHaveProperty("note");
    expect(issue("damaged")).toBeUndefined();
  });

  it("needs two different warehouses for a transfer", () => {
    const to = (to_warehouse_id: string) =>
      parse({ type: "transfer", to_warehouse_id }).errors;
    expect(to("")).toHaveProperty("to_warehouse_id");
    expect(to(MAIN)).toHaveProperty("to_warehouse_id");
    expect(to(KITCHEN)).toBeUndefined();
  });

  it("dates a count today and allows an empty shelf", () => {
    const { data } = parse({
      type: "count",
      doc_date: "2026-01-01",
      lines: [{ item_id: uuid(21), unit: "lon", quantity: "0", booked: 5 }],
    });
    expect(data).toMatchObject({
      doc_date: TODAY,
      lines: [{ quantity: 0, booked: 5 }],
    });
  });

  it("writes an owed purchase only with a supplier, a paid one with a fund", () => {
    const money = {
      expense_category_id: uuid(51),
      expense_department_id: uuid(52),
    };
    expect(parse({ ...money, payment: "draft" }).errors).toHaveProperty(
      "supplier_id",
    );
    expect(parse({ ...money, payment: "paid" }).errors).toHaveProperty(
      "account_id",
    );
    expect(
      parse({ ...money, payment: "draft", supplier_id: uuid(41) }).data
        ?.expense,
    ).toMatchObject({ status: "draft", category_id: uuid(51) });
  });

  it("never writes an expense for goods that were not bought", () => {
    expect(
      parse({ reason: "opening", payment: "paid" }).data?.expense,
    ).toBeNull();
  });
});
