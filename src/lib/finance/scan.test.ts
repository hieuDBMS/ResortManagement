import { describe, expect, it } from "vitest";

import { itemsTotal } from "@/lib/finance/items";
import {
  expenseFieldsFromScan,
  incomeFieldsFromScan,
  matchOption,
  normalizeScan,
  scanPrompt,
  scanSchema,
  type RawScan,
} from "@/lib/finance/scan";
import type { FinanceCatalogs } from "@/lib/finance/types";

const catalogs: FinanceCatalogs = {
  hiddenIncomeCategories: [],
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
};

const TODAY = "2026-12-17";

function raw(overrides: Partial<RawScan> = {}): RawScan {
  return {
    readable: true,
    document_date: "2026-12-15",
    seller_name: "Cty Hải Sản Biển Xanh",
    buyer_name: "",
    document_number: "0001234",
    handwriting: [],
    printed_total: overrides.total_amount ?? 2_450_000,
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
});

describe("scanPrompt", () => {
  it("states the date format and Vietnamese thousands separators", () => {
    const prompt = scanPrompt("expense", TODAY);
    expect(prompt).toContain("chép ngày đúng như ghi");
    expect(prompt).toContain("1.250.000 là 1250000");
    expect(prompt).toContain(TODAY);
  });

  it("keeps dishes of fish and shrimp apart from selling them (FR-F24)", () => {
    expect(scanPrompt("income", TODAY)).toContain('"Bán tôm"');
    expect(scanPrompt("expense", TODAY)).not.toContain('"Bán tôm"');
  });

  it("explains the handwritten purchase book for expenses only (FR-F16)", () => {
    expect(scanPrompt("expense", TODAY)).toContain("MỖI NGÀY");
    expect(scanPrompt("income", TODAY)).not.toContain("MỖI NGÀY");
  });
});

describe("handwritten purchase book (FR-F16)", () => {
  it("fills the day's total without warnings", () => {
    // The sample page of 17/12/2026, as the model answers it.
    const items: Array<[string, number, number]> = [
      ["Bánh canh", 1, 14_000],
      ["Bí đỏ", 1, 14_000],
      ["Giá hẹ", 1, 10_000],
      ["Tỏi", 1, 40_000],
      ["Hành tím", 1, 40_000],
      ["Bột ngọt", 1, 35_000],
      ["Đậu phộng", 1, 10_000],
      ["Chanh", 1, 20_000],
      ["Bún", 1, 14_000],
      ["Mực", 2, 20_000],
      ["Rau", 1, 5_000],
      ["Trái thơm", 1, 15_000],
    ];
    const { data } = normalizeScan(
      raw({
        document_date: "17/12/2026",
        seller_name: "",
        document_number: "",
        printed_total: 0,
        total_amount: 257_000,
        summary: "Mua thực phẩm hàng ngày",
        payment_method: "",
        lines: items.map(([description, quantity, unit_price]) => ({
          kind: "service",
          description,
          quantity,
          unit_price,
        })),
      }),
      "expense",
      catalogs,
      "2026-12-18",
    );
    expect(data).toMatchObject({
      date: "2026-12-17",
      amount: 257_000,
      category_id: "ec-food",
      department_id: "d-fb",
      description: "Mua thực phẩm hàng ngày",
      warnings: [],
    });
  });
});

describe("payment method over the cash default (FR-F18)", () => {
  const cash = { payment_method_id: "pm-cash", account_id: "a-cash" };
  const fields = (payment_method: string) =>
    expenseFieldsFromScan(
      normalizeScan(raw({ payment_method }), "expense", catalogs, TODAY).data!,
    );

  it("keeps cash when the receipt does not say, and takes what it says", () => {
    expect({ ...cash, ...fields("") }).toMatchObject(cash);
    expect({ ...cash, ...fields("Chuyển khoản") }).toMatchObject({
      payment_method_id: "pm-bank",
      account_id: "a-bank",
    });
  });

  it("does not keep the cash fund for a method without a fund", () => {
    const scan = {
      kind: "expense" as const,
      payment_method_id: "x",
      warnings: [],
    };
    expect(
      { ...cash, ...expenseFieldsFromScan(scan) }.account_id,
    ).toBeUndefined();
  });
});

describe("items of a scanned expense (FR-E06)", () => {
  const scan = (overrides: Partial<RawScan>) =>
    normalizeScan(raw(overrides), "expense", catalogs, TODAY).data!;
  const line = (
    description: string,
    quantity: number,
    unit_price: number,
    more: object = {},
  ) => ({ kind: "service", description, quantity, unit_price, ...more });

  it("keeps each item with its quantity, unit and price", () => {
    const data = scan({
      total_amount: 54_000,
      lines: [
        line("Mực", 2, 20_000, { unit: " con " }),
        line("Bánh canh", 1, 14_000),
      ],
    });
    expect(data.items).toEqual([
      { name: "Mực", quantity: 2, unit: "con", unit_price: 20_000 },
      { name: "Bánh canh", quantity: 1, unit: "", unit_price: 14_000 },
    ]);
    expect(expenseFieldsFromScan(data).items).toEqual(data.items);
  });

  it("turns printed and handwritten discounts into negative items", () => {
    const items = scan({
      handwriting: ["bớt 5K"],
      printed_total: 35_000,
      total_amount: 30_000,
      lines: [
        line("Mực", 2, 20_000),
        line("Giảm giá", 1, 5_000, { kind: "discount" }),
      ],
    }).items!;
    expect(items.map((item) => item.unit_price)).toEqual([
      20_000, -5_000, -5_000,
    ]);
    expect(itemsTotal(items)).toBe(30_000);
  });

  it("divides the written line total when it is not quantity × price (FR-E07)", () => {
    const data = scan({
      total_amount: 218_000,
      lines: [
        line("Chổi", 6, 32_000, { unit: "cây", amount: 190_000 }),
        line("Bún", 2, 0, { amount: 28_000 }), // no price on the paper
      ],
    });
    expect(data.items!.map((item) => item.unit_price)).toEqual([
      31_666.666667, 14_000,
    ]);
    expect(itemsTotal(data.items!)).toBe(218_000);
    expect(data.warnings).toEqual([]);
  });

  it("has no items when only the total was read", () => {
    expect(scan({ lines: [] })).not.toHaveProperty("items");
  });

  it("asks for one short string per line of an expense (FR-F19)", () => {
    const line = (kind: "expense" | "income") =>
      scanSchema(kind, catalogs).properties.lines.items;
    expect(line("expense")).toEqual({ type: "string" });
    expect(line("income").required).toContain("category");
    expect(line("income").required).toEqual(
      Object.keys(line("income").properties!),
    );
  });

  it("reads the short lines, also with parts missing (FR-F19)", () => {
    const { items, warnings } = scan({
      printed_total: 0,
      total_amount: 239_000,
      lines: [
        "Bánh canh|1|kg|24000|24000",
        "Bánh mì||||20000",
        "Cá|0,5|kg|100.000|50K",
        "Cây|6|cây|32000|190000",
        "Giảm giá||||-45000",
        "|1|kg|5000|5000",
        "Rau",
      ],
    });
    expect(items).toMatchObject([
      { name: "Bánh canh", quantity: 1, unit: "kg", unit_price: 24_000 },
      { name: "Bánh mì", quantity: 1, unit: "", unit_price: 20_000 },
      { name: "Cá", quantity: 0.5, unit: "kg", unit_price: 100_000 },
      { name: "Cây", quantity: 6, unit: "cây" },
      { name: "Giảm giá", quantity: 1, unit_price: -45_000 },
      { name: "Rau", quantity: 1, unit_price: 0 },
    ]);
    expect(warnings).toEqual([]);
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

  it("prefers the name with the same accents (FR-F24)", () => {
    const sources = [
      { id: "aubergine", name: "Bán cà" },
      { id: "fish", name: "Bán cá" },
    ];
    expect(matchOption(sources, "Bán cá")).toBe("fish");
    expect(matchOption(sources, "Bán cà")).toBe("aubergine");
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
      "15/13/2026",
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

  it("reads the printed date day first, however it is written", () => {
    for (const [document_date, date] of [
      ["11/12/2026", "2026-12-11"],
      ["9/12/26", "2026-12-09"],
      ["19:42 05-12-2026", "2026-12-05"],
      ["Ngày 5 tháng 12 năm 2026", "2026-12-05"],
      ["2026-12-05", "2026-12-05"],
    ]) {
      const { data } = normalizeScan(
        raw({ document_date }),
        "expense",
        catalogs,
        TODAY,
      );
      expect(data?.date).toBe(date);
    }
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

/** A restaurant bill corrected by pen: "CK", "giảm 10%", "539K". */
const correctedBill = (overrides: Partial<RawScan> = {}) =>
  raw({
    seller_name: "Dung Hoa Resort",
    buyer_name: "Khách lẻ",
    document_number: "170011",
    handwriting: ["CK", "giảm 10%", "539K"],
    printed_total: 599_000,
    total_amount: 539_000,
    payment_method: "Chuyển khoản",
    category: "Nhà hàng",
    lines: [
      {
        kind: "service",
        description: "Lẩu hải sản",
        quantity: 1,
        unit_price: 449_000,
      },
      {
        kind: "service",
        description: "Thịt luộc rau rừng (nhỏ)",
        quantity: 1,
        unit_price: 150_000,
      },
    ],
    ...overrides,
  });

describe("normalizeScan: handwritten corrections (FR-F08)", () => {
  it("fills the amount really paid and shows what was written and printed", () => {
    const { data } = normalizeScan(correctedBill(), "income", catalogs, TODAY);
    expect(data).toMatchObject({
      amount: 539_000,
      payment_method_id: "pm-bank",
      account_id: "a-bank",
    });
    const warnings = data!.warnings.join(" ");
    expect(warnings).toContain('"CK", "giảm 10%", "539K"');
    expect(warnings).toMatch(/in 599\.000.*thực trả 539\.000/);
    expect(warnings).not.toMatch(/khác tổng tiền/);
  });

  it("warns when the amount does not fit the handwritten discount", () => {
    const warningsFor = (handwriting: string[], total_amount: number) =>
      normalizeScan(
        correctedBill({ handwriting, total_amount, printed_total: 3_170_000 }),
        "income",
        catalogs,
        TODAY,
      ).data!.warnings.join(" ");
    // "3tr1" misread as 3tr.
    expect(warningsFor(["bớt 70K còn 3tr"], 3_000_000)).toMatch(
      /không khớp giảm giá viết tay.*3\.100\.000/,
    );
    expect(warningsFor(["bớt 70K còn 3tr1"], 3_100_000)).not.toMatch(
      /không khớp giảm/,
    );
    expect(warningsFor(["giảm 10%"], 2_850_000)).not.toMatch(/không khớp giảm/);
    expect(warningsFor(["CK"], 3_000_000)).not.toMatch(/không khớp giảm/);
    // A transfer of 500K, not a discount of 500K.
    expect(warningsFor(["CK 500K"], 500_000)).not.toMatch(/không khớp giảm/);
  });

  it("does not take the label of the total for a note (FR-F16)", () => {
    const { data } = normalizeScan(
      raw({ handwriting: ["Tổng", "Cộng:", "CK"] }),
      "expense",
      catalogs,
      TODAY,
    );
    const text = data!.warnings.join(" ");
    expect(text).toContain('"CK"');
    expect(text).not.toMatch(/Tổng"|Cộng/);
  });

  it("warns about a handwritten deposit, which is not a discount (FR-F14)", () => {
    const bill = (handwriting: string[]) =>
      normalizeScan(
        correctedBill({ handwriting, total_amount: 599_000 }),
        "income",
        catalogs,
        TODAY,
      ).data!;
    const deposit = bill(["CK 16 tây đã cọc 875"]);
    expect(deposit.amount).toBe(599_000);
    expect(deposit.warnings.join(" ")).toMatch(/tiền cọc.*tính hai lần/);
    expect(deposit.warnings.join(" ")).not.toMatch(/không khớp giảm/);
    expect(bill(["CK"]).warnings.join(" ")).not.toMatch(/cọc/);
  });

  it("never invents a discount without handwriting, but warns", () => {
    const { data } = normalizeScan(
      correctedBill({ handwriting: [] }),
      "income",
      catalogs,
      TODAY,
    );
    expect(data?.amount).toBe(539_000);
    expect(data?.warnings.join(" ")).toMatch(/khác tổng tiền/);
  });
});

describe("normalizeScan: one receipt, several income sources (FR-F09)", () => {
  const line = (
    description: string,
    quantity: number,
    unit_price: number,
    category: string,
    kind = "service",
  ) => ({ kind, description, quantity, unit_price, category });
  const mixed = (overrides: Partial<RawScan> = {}) =>
    raw({
      document_number: "170008",
      total_amount: 2_300_000,
      category: "Tiền phòng",
      lines: [
        line("lưu trú thêm giờ", 1, 1_625_000, "Tiền phòng", "room"),
        line("cà na", 10, 50_000, "Nhà hàng"),
        line("bưởi", 5, 35_000, "Nhà hàng"),
      ],
      ...overrides,
    });
  const scan = (value: RawScan) =>
    normalizeScan(value, "income", catalogs, TODAY).data!;

  it("splits room and food", () => {
    const data = scan(mixed());
    expect(data.parts).toEqual([
      {
        category_id: "ic-room",
        amount: 1_625_000,
        description: "Lưu trú thêm giờ · CT 170008",
        items: [
          {
            name: "Lưu trú thêm giờ",
            quantity: 1,
            unit: "",
            unit_price: 1_625_000,
          },
        ],
      },
      {
        category_id: "ic-fb",
        amount: 675_000,
        description: "Thanh toán hóa đơn nhà hàng · CT 170008",
        items: [
          { name: "Cà na", quantity: 10, unit: "", unit_price: 50_000 },
          { name: "Bưởi", quantity: 5, unit: "", unit_price: 35_000 },
        ],
      },
    ]);
    expect(data.amount).toBe(2_300_000);
  });

  it("shares a handwritten discount so the parts add up to what was paid", () => {
    const data = scan(
      mixed({
        handwriting: ["giảm 10%", "2tr07"],
        printed_total: 2_300_000,
        total_amount: 2_070_000,
      }),
    );
    expect(data.parts?.map((part) => part.amount)).toEqual([
      1_462_500, 607_500,
    ]);
    expect(data.warnings.join(" ")).toMatch(/chia theo tỷ lệ/);
    // The list of each part says so too, or the database would refuse it (FR-F25).
    for (const { amount, items } of data.parts!) {
      expect(itemsTotal(items!)).toBe(amount);
      expect(items!.at(-1)).toMatchObject({
        name: "Giảm giá (chia theo tỷ lệ)",
        unit_price: expect.any(Number),
      });
    }
  });

  it("keeps a free item with its source, or on the largest part (FR-F25)", () => {
    const value = mixed();
    value.lines.push(
      line("trà đá", 1, 0, "Nhà hàng"),
      line("nước chào", 2, 0, ""),
    );
    const names = scan(value).parts!.map((part) =>
      part.items!.map((item) => item.name),
    );
    expect(names).toEqual([
      ["Lưu trú thêm giờ", "Nước chào"],
      ["Cà na", "Bưởi", "Trà đá"],
    ]);
  });

  it("does not take a discount twice when the model already listed it", () => {
    const value = mixed({
      handwriting: ["giảm 300k"],
      printed_total: 2_300_000,
      total_amount: 2_000_000,
    });
    value.lines.push(line("giảm giá", 1, -300_000, "", "discount"));
    const amounts = scan(value).parts!.map((part) => part.amount);
    expect(amounts[0] + amounts[1]).toBe(2_000_000);
  });

  it("skips lines without a description and reads at most 50", () => {
    const lines = Array.from({ length: 60 }, (_, i) =>
      line(
        i === 0 ? "" : `Dòng ${i}`,
        1,
        1000,
        i < 10 ? "Tiền phòng" : "Nhà hàng",
      ),
    );
    const data = scan(mixed({ lines, total_amount: 49_000 }));
    expect(data.parts?.map((part) => part.amount)).toEqual([9_000, 40_000]);
  });

  it("gives the rounding to the largest part", () => {
    const data = scan(
      mixed({
        total_amount: 100_000,
        lines: [
          line("a", 1, 50_001, "Tiền phòng"),
          line("b", 1, 50_000, "Nhà hàng"),
          line("giảm", 1, 1, "", "discount"),
        ],
      }),
    );
    const amounts = data.parts!.map((part) => part.amount);
    expect(amounts[0] + amounts[1]).toBe(100_000);
    expect(data.parts!.map((part) => itemsTotal(part.items!))).toEqual(amounts);
  });

  it("leaves an unknown source for the person to pick", () => {
    const value = mixed();
    Object.assign(value.lines[2], { category: "" });
    expect(scan(value).parts?.map((part) => part.category_id)).toEqual([
      "ic-room",
      "ic-fb",
      undefined,
    ]);
  });

  it("does not split one source, or lines that miss the total", () => {
    const food = scan(
      mixed({
        category: "",
        total_amount: 500_000,
        lines: [line("cà na", 10, 50_000, "Nhà hàng")],
      }),
    );
    expect(food.parts).toBeUndefined();
    expect(food.category_id).toBe("ic-fb");

    const wrong = scan(mixed({ total_amount: 2_500_000 }));
    expect(wrong.parts).toBeUndefined();
    expect(wrong.warnings.join(" ")).toMatch(/chưa tách được/);
  });

  it("a later scan of one source clears the split and the items", () => {
    const first = incomeFieldsFromScan(scan(mixed()));
    expect(first.parts).toHaveLength(2);
    expect(first.items).toHaveLength(3);
    const second = incomeFieldsFromScan(scan(raw({ lines: [] })));
    expect(second).toHaveProperty("parts", undefined);
    expect(second).toHaveProperty("items", undefined);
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
      description: "Thanh toán hóa đơn nhà hàng · Đoàn khách ABC · CT 0001234",
    });
    expect(data?.department_id).toBeUndefined();
  });

  it("words every restaurant bill the same; its list has the dishes (FR-F11, FR-F25)", () => {
    const { data } = normalizeScan(correctedBill(), "income", catalogs, TODAY);
    expect(data?.description).toBe(
      "Thanh toán hóa đơn nhà hàng · Khách lẻ · CT 170011",
    );
    expect(data?.items?.map((item) => item.name)).toEqual([
      "Lẩu hải sản",
      "Thịt luộc rau rừng (nhỏ)",
      "Giảm giá (ghi tay trên hóa đơn)",
    ]);
    expect(itemsTotal(data!.items!)).toBe(data!.amount);
  });

  it("notes the dishes when the bill shows none of their prices", () => {
    const bill = correctedBill();
    const beer = { kind: "service", quantity: 2, unit_price: 0 };
    bill.lines = [
      { ...beer, quantity: 1, description: "Lẩu hải sản" },
      { ...beer, description: "Bia Tiger" },
      { ...beer, description: "bia tiger" },
    ];
    const { data } = normalizeScan(bill, "income", catalogs, TODAY);
    expect(data?.items).toBeUndefined();
    expect(data?.description).toBe(
      "Thanh toán hóa đơn nhà hàng · Ghi chú: Lẩu hải sản, Bia Tiger x4 · Khách lẻ · CT 170011",
    );
  });

  it("keeps the summary for other income sources", () => {
    const { data } = normalizeScan(
      raw({ category: "Tiền phòng", summary: "Tiền phòng 2 đêm" }),
      "income",
      catalogs,
      TODAY,
    );
    expect(data?.description).toBe("Tiền phòng 2 đêm · CT 0001234");
  });
});

describe("normalizeScan: room name on room income (FR-F15)", () => {
  const stay = {
    kind: "room",
    description: "phòng lưu trú",
    quantity: 1,
    unit_price: 1_450_000,
    category: "Tiền phòng",
  };
  const food = {
    kind: "service",
    description: "bưởi",
    quantity: 5,
    unit_price: 35_000,
    category: "Nhà hàng",
  };
  const read = (overrides: Partial<RawScan>) =>
    normalizeScan(
      raw({
        summary: "Thanh toán lưu trú",
        document_number: "170007",
        category: "Tiền phòng",
        total_amount: 1_450_000,
        lines: [stay],
        ...overrides,
      }),
      "income",
      catalogs,
      TODAY,
    ).data!;

  it.each([
    ["VIP 2", "Phòng VIP 2"],
    ["VIP2", "Phòng VIP2"],
    ["Phòng 2", "Phòng 2"],
    ["PHÒNG 2 - PHÒNG THƯỜNG", "Phòng 2"],
    ["Bàn: VIP 2 - PHÒNG VIP", "Phòng VIP 2"],
    ["PHÒNG 2".normalize("NFD"), "Phòng 2"],
  ])("writes %s as %s", (room, expected) => {
    expect(read({ room }).description).toBe(
      `${expected} · Thanh toán lưu trú · CT 170007`,
    );
  });

  it.each(["", "GROUP 1 - GROUP KHÁCH LẺ", "Bàn 5", "PHÒNG VIP", "Phòng"])(
    "adds nothing for %j",
    (room) => {
      expect(read({ room }).description).toBe("Thanh toán lưu trú · CT 170007");
    },
  );

  it("starts the text with a capital letter, with or without a room", () => {
    const summary = "đặt phòng thêm giờ";
    expect(read({ room: "VIP 2", summary }).description).toBe(
      "Phòng VIP 2 · Đặt phòng thêm giờ · CT 170007",
    );
    expect(read({ summary }).description).toBe(
      "Đặt phòng thêm giờ · CT 170007",
    );
    const { data } = normalizeScan(
      raw({ summary: "mua hải sản" }),
      "expense",
      catalogs,
      TODAY,
    );
    expect(data?.description).toMatch(/^Mua hải sản · /);
  });

  it("names the room only on the room part of a split receipt", () => {
    const { parts } = read({
      room: "VIP 2",
      total_amount: 1_625_000,
      lines: [stay, food],
    });
    expect(parts?.map((part) => part.description)).toEqual([
      "Phòng VIP 2 · Phòng lưu trú · CT 170007",
      "Thanh toán hóa đơn nhà hàng · CT 170007",
    ]);
  });

  it("leaves restaurant bills and expenses alone", () => {
    const meal = read({
      room: "VIP 2",
      category: "Nhà hàng",
      total_amount: 175_000,
      lines: [food],
    });
    expect(meal.description).not.toContain("VIP");
    expect(scanSchema("expense", catalogs).required).not.toContain("room");
    expect(scanSchema("income", catalogs).required).toContain("room");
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

  it("maps income fields", () => {
    const income = normalizeScan(raw(), "income", catalogs, TODAY).data!;
    expect(incomeFieldsFromScan(income)).toMatchObject({
      income_date: "2026-12-15",
      amount: 2_450_000,
    });
  });
});
