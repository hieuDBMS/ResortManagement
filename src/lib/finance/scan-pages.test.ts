import { describe, expect, it } from "vitest";

import { itemsTotal } from "@/lib/finance/items";
import { normalizeScan, type RawScan } from "@/lib/finance/scan";
import { joinDays, withTyped, type Page } from "@/lib/finance/scan-pages";
import type { FinanceCatalogs } from "@/lib/finance/types";

const TODAY = "2026-12-19";

const catalogs: FinanceCatalogs = {
  hiddenIncomeCategories: [],
  incomeCategories: [],
  expenseCategories: [
    { id: "food", name: "Thực phẩm" },
    { id: "goods", name: "Vật tư" },
  ],
  departments: [],
  paymentMethods: [
    { id: "cash", name: "Tiền mặt", kind: "cash", default_account_id: "a" },
    { id: "bank", name: "Chuyển khoản", kind: "bank", default_account_id: "b" },
  ],
  accounts: [],
};

/** The two sample photos of 8/12/2026, as the model answered them. */
const PAGE_1 = [
  "Cá rô phi|20|kg|60000|1200000",
  "Bưởi|50|kg|30000|1500000",
  "Rau|10|kg|25000|250000",
  "Mực|5|kg|360000|1800000",
  "Tôm|20|kg|300000|6000000",
  "Gà vườn|25|kg|120000|3000000",
  "Sữa tắm+gội|10|lít|15000|150000",
  "Thùng rác|11|cái|180000|1980000",
  "Hộp thực phẩm|10|cái|55000|550000",
  "Hộp TP to|3|cái|70000|210000",
  "Giấy toilet|5|lốc|28000|140000",
  "Xịt muỗi|10|chai|49000|490000",
  "Khăn lạnh cam|1|lốc|85000|85000",
  "Khăn lạnh xanh|2|lốc|60000|120000",
];
const PAGE_2 = [
  "Bịch rác|3|lốc|32000|96000",
  "Đường vàng|2|bịch|29000|58000",
  "Đường trắng|2|bịch|25000|50000",
  "Cà phê|3|bịch|108000|324000",
  "Trà|2|hộp|95000|190000",
  "Kẹo|2,5|kg|135000|338000",
  "Giấy rút|15|hộp|22000|330000",
  "Hộp thực phẩm bé|5|hộp|25000|125000",
  "Dụng cụ điện||||904000",
  "Sửa xe điện (tiền công)||||1000000",
  "Nguyên liệu nấu ăn|10|mâm||5192000",
];
const NOTE = "Tổng chi tiêu 8/12/2026 : 26.082K";

function read(lines: string[], overrides: Partial<RawScan> = {}) {
  const { data, error } = normalizeScan(
    {
      readable: true,
      book: true,
      date_place: overrides.document_date ? "left_of_items" : "none",
      total_note: "",
      document_date: "",
      seller_name: "",
      document_number: "",
      handwriting: [],
      printed_total: 0,
      total_amount: 0,
      summary: "Mua hàng",
      category: "Thực phẩm",
      department: "",
      payment_method: "",
      lines,
      warnings: [],
      ...overrides,
    },
    "expense",
    catalogs,
    TODAY,
  );
  if (!data) throw new Error(error);
  return data;
}

/** Pages in the order picked, each in a photo of its own unless told. */
const days = (...results: Array<ReturnType<typeof read> | Partial<Page>>) =>
  joinDays(
    results.map((one, i) => ({
      id: i + 1,
      file: i + 1,
      ...("kind" in one ? { result: one } : one),
    })) as Page[],
  );
const brief = (found: ReturnType<typeof days>) =>
  found.map(({ ids, result }) => [ids, result.date, result.amount]).sort();

/** Distinct items that add up to the amounts. */
const lines = (...amounts: number[]) =>
  amounts.map((amount) => `Món ${amount}||||${amount}`);
const dated = (date: string, ...amounts: number[]) =>
  read(lines(...amounts), { document_date: date });

describe("the sample day on two photos (FR-F22)", () => {
  const first = read(PAGE_1, { document_date: "8/12/26" });
  // The sheet beside the second page starts with 9/12/2026.
  const second = read(PAGE_2, {
    document_date: "9/12/2026",
    date_place: "right_of_items",
    total_note: NOTE,
    total_amount: 26_082_000,
  });

  it.each([
    ["in order", [first, second]],
    ["the other way round", [second, first]],
  ])("is one expense with every item and the written total, %s", (_, pages) => {
    const found = days(...pages);
    expect(found).toHaveLength(1);
    const { result } = found[0];
    expect(result).toMatchObject({ date: "2026-12-08", amount: 26_082_000 });
    expect(result.items).toHaveLength(25);
    expect(result.items![0].name).toBe("Cá rô phi");
    expect(result.items![24].name).toBe("Nguyên liệu nấu ăn");
    expect(itemsTotal(result.items!)).toBe(26_082_000);
    expect(result.warnings).toEqual([expect.stringContaining("Đã gộp 2 phần")]);
  });

  it("warns when an amount was misread, because the total no longer fits", () => {
    const misread = read(
      PAGE_2.map((line) => line.replace("|330000", "|33000")),
      { total_note: NOTE },
    );
    const [{ result }] = days(first, misread);
    expect(result.amount).toBe(26_082_000);
    const warnings = result.warnings.join("\n");
    expect(warnings).toMatch(/25\.785\.000.*khác tổng tiền/);
    expect(warnings).toMatch(/"Giấy rút".*330\.000.*33\.000/);
  });

  it("puts back rows that were split between two dates of the next page", () => {
    const part = (rows: string[], date: string) =>
      read(rows, {
        document_date: date,
        date_place: "right_of_items",
        total_note: NOTE,
      });
    const found = days(
      { file: "p2", result: part(PAGE_2.slice(0, 5), "9/12/2026") },
      { file: "p2", result: part(PAGE_2.slice(5), "10/12/2026") },
      first,
    );
    expect(brief(found)).toEqual([[[3, 1, 2], "2026-12-08", 26_082_000]]);
  });

  it("keeps the date and total of the paper for the second page alone", () => {
    const [{ result }] = days(second);
    expect(result).toMatchObject({ date: "2026-12-08", amount: 26_082_000 });
    expect(result.warnings.join()).toMatch(/không ghi ngày mua/);
    expect(result.warnings.join()).toMatch(/thiếu trang/);
  });
});

describe("which day a page without a date belongs to (FR-F22)", () => {
  it("joins any number of pages when only one date is written", () => {
    expect(
      brief(days(dated("8/12/2026", 100), read(lines(20)), read(lines(3)))),
    ).toEqual([[[1, 2, 3], "2026-12-08", 123]]);
  });

  it("follows the page before it when there are several dates", () => {
    const found = days(
      dated("8/12/2026", 100),
      read(lines(20)),
      dated("9/12/2026", 300),
      read(lines(4)),
    );
    expect(brief(found)).toEqual([
      [[1, 2], "2026-12-08", 120],
      [[3, 4], "2026-12-09", 304],
    ]);
  });

  it("gives rows above the first date to the day before", () => {
    const found = days(
      { file: "a", result: dated("8/12/2026", 100) },
      { file: "b", result: read(lines(20)) },
      { file: "b", result: dated("9/12/2026", 300) },
    );
    expect(brief(found)).toEqual([
      [[1, 2], "2026-12-08", 120],
      [[3], "2026-12-09", 300],
    ]);
    // Without the page before, they are not the day written below them.
    const alone = days(
      { file: "b", result: read(lines(20)) },
      { file: "b", result: dated("9/12/2026", 300) },
    );
    expect(brief(alone)).toEqual([
      [[1], TODAY, 20],
      [[2], "2026-12-09", 300],
    ]);
  });

  it("does not guess when the photos are not in the order of the days", () => {
    const found = days(
      read(lines(4)),
      dated("9/12/2026", 300),
      read(lines(20)),
      dated("8/12/2026", 100),
    );
    expect(found).toHaveLength(4);
    expect(found.at(-1)!.result.warnings.join()).toMatch(/chưa rõ/);
  });

  it("uses the written total, or its date, when the order says nothing", () => {
    for (const note of ["Tổng 120K", "Tổng 8/12: 999K"]) {
      const found = days(
        dated("9/12/2026", 300_000),
        read(lines(20_000), { total_note: note }),
        dated("8/12/2026", 100_000),
      );
      expect(found.find(({ ids }) => ids.length === 2)?.ids).toEqual([3, 2]);
    }
  });

  it("is not the day of the next page, whose date shows beside it", () => {
    // Real photos: the page of 16/12 without its date column, and 17/12.
    const page = read(lines(1_454_000), {
      document_date: "17/12/2026",
      date_place: "right_of_items",
      total_note: "Tổng 1.454K",
    });
    const found = days(dated("17/12/2026", 257_000), page);
    expect(brief(found)).toEqual([
      [[1], "2026-12-17", 257_000],
      [[2], TODAY, 1_454_000],
    ]);
    expect(found[1].result.warnings[0]).toMatch(/17\/12\/2026.*trang kế bên/);
  });

  it("does not join a page whose total names another day", () => {
    const found = days(
      dated("8/12/2026", 100),
      read(lines(20), { total_note: "Tổng 7/12/2026: 20" }),
    );
    expect(brief(found).map(([ids, date]) => [ids, date])).toEqual([
      [[1], "2026-12-08"],
      [[2], "2026-12-07"],
    ]);
  });

  it("points out a page with a total of its own", () => {
    const [{ result }] = days(
      dated("8/12/2026", 100_000),
      read(lines(20_000), { total_note: "Tổng: 20K" }),
    );
    expect(result.amount).toBe(120_000);
    expect(result.warnings.join()).toMatch(/Phần 2 có dòng tổng riêng/);
  });

  it("joins pages with the same date, and never different dates", () => {
    expect(
      brief(days(dated("8/12/2026", 100), dated("8/12/2026", 20))),
    ).toEqual([[[1, 2], "2026-12-08", 120]]);
    expect(days(dated("8/12/2026", 100), dated("9/12/2026", 20))).toHaveLength(
      2,
    );
  });
});

describe("pages that must stay apart (FR-F22)", () => {
  it("does not count a page photographed twice", () => {
    for (const again of [
      read(PAGE_1, { document_date: "8/12/26" }),
      // Read without its date, and with one amount misread.
      read(PAGE_1.map((line) => line.replace("|490000", "|430000"))),
    ]) {
      const found = days(read(PAGE_1, { document_date: "8/12/26" }), again);
      expect(found).toHaveLength(2);
      expect(found[0].result.amount).toBe(17_475_000);
      expect(found[1].result.date).toBe("2026-12-08");
      expect(found[1].result.warnings.join()).toMatch(/chụp lại/);
    }
  });

  it("does not add to a record that is saved or open, but takes its date", () => {
    const found = days(
      { result: dated("8/12/2026", 100), locked: true },
      read(lines(20)),
    );
    expect(brief(found)).toEqual([[[2], "2026-12-08", 20]]);
    expect(found[0].result.warnings.join()).toMatch(/xử lý riêng/);
  });

  it("does not exceed the items an expense can have", () => {
    const many = (from: number) =>
      lines(...Array.from({ length: 50 }, (_, i) => from + i));
    const found = days(
      read(many(1000), { document_date: "8/12/2026" }),
      read(many(2000)),
      read(many(3000)),
    );
    expect(found.map(({ result }) => result.items!.length)).toEqual([100, 50]);
    expect(found[1].result.date).toBe("2026-12-08");
  });

  it("ignores receipts that are not from the book", () => {
    const bill = read(lines(5), { book: false, document_date: "8/12/2026" });
    expect(bill.book).toBeUndefined();
    expect(brief(days(bill, read(lines(20))))).toEqual([[[2], TODAY, 20]]);
  });
});

describe("what the joined expense says", () => {
  it("takes the description of the larger page and the payment that is written", () => {
    const [{ result }] = days(
      read(lines(100), { document_date: "8/12/2026", summary: "Ít" }),
      read(lines(900), {
        summary: "Nhiều",
        category: "Vật tư",
        payment_method: "Chuyển khoản",
      }),
    );
    expect(result).toMatchObject({
      description: "Nhiều",
      category_id: "goods",
      payment_method_id: "bank",
      account_id: "b",
    });
  });

  it("warns when the pages name different payment methods", () => {
    const [{ result }] = days(
      read(lines(100), {
        document_date: "8/12/2026",
        payment_method: "Tiền mặt",
      }),
      read(lines(20), { payment_method: "Chuyển khoản" }),
    );
    expect(result.payment_method_id).toBe("cash");
    expect(result.warnings.join()).toMatch(/cách thanh toán khác nhau/);
  });

  it("gives the same answer when asked again with its own result", () => {
    const [first] = days(dated("8/12/2026", 100), read(lines(20)));
    const again = days({ id: 9, result: first.joined }, read(lines(3)));
    expect(again[0].result.amount).toBe(123);
    expect(again[0].result.warnings[0]).toMatch(/Đã gộp 3 phần/);
  });
});

describe("withTyped", () => {
  it("keeps corrections of the manager when a page is added", () => {
    const draft = {
      savedAt: 0,
      fields: {
        expense_date: "2026-12-07",
        description: "Đi chợ",
        category_id: "goods",
        department_id: "",
        supplier_name: "Chợ Đầm",
        payment_method_id: "bank",
        account_id: "b",
        status: "draft",
        items: JSON.stringify([
          { name: "Rau", quantity: 2, unit: "kg", unit_price: 50 },
          { name: "", quantity: 1, unit: "", unit_price: null },
        ]),
      },
    };
    const typed = withTyped(dated("8/12/2026", 90), draft);
    const [{ result }] = days(typed, read(lines(900), { summary: "Khác" }));
    expect(result).toMatchObject({
      date: "2026-12-07",
      description: "Đi chợ",
      supplier_name: "Chợ Đầm",
      category_id: "goods",
      payment_method_id: "bank",
      status: "draft",
      amount: 1_000,
    });
    expect(result.items).toHaveLength(2);
  });
});

describe("reading a page of the book", () => {
  it("adds up the items itself when no total is written", () => {
    const page = read(PAGE_1, {
      document_date: "8/12/26",
      total_amount: 16_905_000, // the sum the model made up for this page
    });
    expect(page.amount).toBe(17_475_000);
    expect(page.warnings).toEqual([]);
  });

  it("trusts the copied total line over the number beside it", () => {
    const page = read(PAGE_2, { total_note: NOTE, total_amount: 96_000 });
    expect(page.amount).toBe(26_082_000);
    expect(page.book?.total_date).toBe("2026-12-08");
  });

  it("reads a date without a year as the last time it came by", () => {
    expect(dated("8/12", 1).date).toBe("2026-12-08");
    expect(dated("25/12", 1).date).toBe("2025-12-25");
  });

  it("does not take the date in the total line for the sheet beside", () => {
    const page = read(PAGE_2, {
      document_date: "8/12/2026",
      date_place: "right_of_items",
      total_note: NOTE,
    });
    expect(page.book).toMatchObject({ undated: true, next_date: undefined });
  });

  it("says which item has no price, and keeps a misplaced one", () => {
    const page = read(["Dụng cụ điện||||", "Sửa xe|||||1000000"], {
      document_date: "8/12/2026",
    });
    expect(page.amount).toBe(1_000_000);
    expect(page.warnings).toEqual([
      'Chưa đọc được giá của "Dụng cụ điện". Hãy nhập giá.',
    ]);
  });
});
