// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import writeXlsxFile from "write-excel-file/node";

import type { FinanceBook } from "@/lib/finance/books";
import { closingByDay, fundsOf, shortNotes } from "@/lib/finance/funds";
import { periodSheet } from "@/lib/finance/period-sheet";
import { comparisonOf, parseRange } from "@/lib/finance/range";
import { inRange } from "@/lib/finance/report";
import type { RevenueTarget } from "@/lib/finance/target";
import type {
  AccountBalance,
  ExpenseRow,
  FinanceEntry,
} from "@/lib/finance/types";
import { reportSheets } from "@/lib/finance/workbook";
import type { ReportSheet } from "@/lib/finance/workbook-cells";
import { chartFeature } from "@/lib/finance/workbook-chart";
import { linksFeature } from "@/lib/finance/workbook-links";
import { sheetXmlFeature } from "@/lib/finance/workbook-sheet-xml";
import type { PeriodStock, StockLine } from "@/lib/inventory/report";

/** The Excel file of a day or a week (FR-D12). */

const { getEntries } = vi.hoisted(() => ({ getEntries: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/finance/data", () => ({ getEntries }));

const TODAY = "2026-12-24";
const plain = (text: string) => text.replace(/\s/g, " ");

const entry = (
  id: string,
  kind: "income" | "expense",
  entry_date: string,
  amount: number,
  fund: "cash" | "company" | "own" = "cash",
): FinanceEntry => ({
  id,
  kind,
  number: `P-${id}`,
  entry_date,
  amount,
  category: kind === "income" ? "Nhà hàng" : "Thực phẩm",
  department: kind === "income" ? null : "Bếp",
  payment_method: fund === "cash" ? "Tiền mặt" : "Chuyển khoản",
  account_id: fund,
  account: fund,
  description: `Khoản ${id}`,
});
const ALL = [
  entry("1", "income", "2026-12-21", 5_000_000),
  entry("2", "income", "2026-12-23", 2_000_000, "company"),
  entry("3", "expense", "2026-12-23", 700_000),
  entry("4", "income", "2026-12-23", 300_000),
  entry("5", "income", "2026-12-24", 1_000_000),
];
const balance = (id: string, name: string, now: number): AccountBalance => ({
  id,
  name,
  kind: id === "cash" ? "cash" : "bank",
  bank_name: null,
  account_no: null,
  opening_balance: 0,
  is_active: true,
  total_in: 0,
  total_out: 0,
  balance: Math.max(0, now),
  short: Math.max(0, -now),
});
/** As of now, after entry 5. */
const BALANCES = [
  balance("cash", "Quỹ tiền mặt", 6_600_000),
  balance("company", "TK công ty", 12_000_000),
  balance("own", "TK cá nhân", 0),
];
const EXPENSES = [
  {
    id: "3",
    supplier_name: "Chợ",
    items: [{ name: "Tôm", quantity: 2, unit: "kg", unit_price: 350_000 }],
    status: "paid",
    void_reason: null,
    amount: 700_000,
    expense_date: "2026-12-23",
  },
  {
    id: "9",
    number: "P-9",
    items: [],
    status: "draft",
    void_reason: null,
    amount: 90_000,
    expense_date: "2026-12-23",
  },
] as unknown as ExpenseRow[];
const LINES = [
  {
    item_id: "a",
    name: "Bia Tiger",
    sku: "T",
    category: "Đồ uống",
    unit: "lon",
    opening_quantity: 30,
    opening_value: 0,
    in_quantity: 24,
    in_value: 0,
    out_quantity: 7.5,
    out_value: 0,
    closing_quantity: 46.5,
    closing_value: 600_000,
    why: "Mua hàng 24, Bán hàng 7,5",
    packs: "1 thùng 22,5 lon",
    evenings: [null, 30, 46.5, null],
  },
] satisfies StockLine[];
const DAYS = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"];
const STOCK: PeriodStock = { start: DAYS[1], days: DAYS, lines: LINES };
const NO_STOCK: PeriodStock = { start: null, days: [], lines: [] };

describe("fundsOf", () => {
  const day = (date: string) =>
    fundsOf(
      BALANCES,
      inRange(ALL, date, date),
      ALL.filter((e) => e.entry_date > date),
    );

  it("works back from the balance now", () => {
    const { funds, total } = day("2026-12-23");
    expect(funds).toEqual([
      {
        id: "cash",
        name: "Quỹ tiền mặt",
        kind: "cash",
        opening: 6_000_000,
        income: 300_000,
        expense: 700_000,
        closing: 5_600_000,
        short: { opening: 0, closing: 0 },
      },
      {
        id: "company",
        name: "TK công ty",
        kind: "bank",
        opening: 10_000_000,
        income: 2_000_000,
        expense: 0,
        closing: 12_000_000,
        short: { opening: 0, closing: 0 },
      },
    ]);
    expect(total).toEqual({
      opening: 16_000_000,
      income: 2_300_000,
      expense: 700_000,
      closing: 17_600_000,
    });
  });

  it("starts a day with what the day before ended with", () => {
    for (const [before, after] of [
      ["2026-12-21", "2026-12-22"],
      ["2026-12-22", "2026-12-23"],
      ["2026-12-23", "2026-12-24"],
    ]) {
      expect(day(after).total.opening).toBe(day(before).total.closing);
    }
    expect(day(TODAY).total.closing).toBe(18_600_000);
  });

  it("gives what is left every evening, no fund below zero", () => {
    const entries = [
      entry("a", "income", "2026-12-21", 5),
      entry("b", "expense", "2026-12-22", 9),
      entry("c", "income", "2026-12-22", 100, "company"),
      { ...entry("d", "expense", "2026-12-22", 50), account_id: "boss" },
      entry("e", "income", "2026-12-23", 7),
    ];
    const { funds, total, short } = fundsOf(
      [balance("cash", "Quỹ tiền mặt", 3), balance("company", "TK", 100)],
      entries,
      [],
    );
    expect([...closingByDay(funds, entries, DAYS)]).toEqual([
      ["2026-12-21", 5],
      // The cash is 4 short: that takes nothing from the money in the bank.
      ["2026-12-22", 100],
      ["2026-12-23", 103],
      ["2026-12-24", 103],
    ]);
    expect(total).toMatchObject({ opening: 0, closing: 103 });
    expect(short).toEqual({ opening: 0, closing: 0 });
  });

  it("shows a shortage in words, never as a minus", () => {
    const entries = [entry("a", "expense", "2026-12-21", 30)];
    const result = fundsOf([balance("cash", "Quỹ tiền mặt", -50)], entries, []);
    expect(result.funds[0]).toMatchObject({ opening: 0, closing: 0 });
    expect(shortNotes(result.short, "ngày").map(plain)).toEqual([
      "Đã chi nhiều hơn tiền ghi trong quỹ 20 ₫ khi bắt đầu ngày.",
      "Đã chi nhiều hơn tiền ghi trong quỹ 50 ₫ khi hết ngày.",
    ]);
    expect([...closingByDay(result.funds, entries, [DAYS[0]])]).toEqual([
      [DAYS[0], 0],
    ]);
  });
});

async function fileOf(
  params: Record<string, string>,
  stock: PeriodStock = STOCK,
  entries = ALL,
  book: FinanceBook = "resort",
  target: RevenueTarget | null = null,
) {
  const { loadFinanceReport } = await import("@/lib/finance/report-data");
  getEntries.mockImplementation(
    async (_: string, from: string, to: string) => ({
      data: inRange(entries, from, to),
      error: null,
    }),
  );
  const range = parseRange(params, TODAY);
  const comparison = comparisonOf(range, "previous", TODAY);
  const report = (await loadFinanceReport(book, range, comparison, TODAY))
    .data!;
  const sold = {
    "2": [
      { name: "Bia Tiger", quantity: 2, unit: "lon", unit_price: 20_000 },
      { name: "Lẩu", quantity: 1, unit: "", unit_price: 1_960_000 },
    ],
  };
  const photos = { "2": [{}, {}] };
  const expenses = EXPENSES.filter(
    (e) => e.expense_date >= range.from && e.expense_date <= range.to,
  );
  const sheet = periodSheet({
    range,
    report,
    expenses,
    sold,
    funds: fundsOf(
      book === "resort" ? BALANCES : [],
      report.entries,
      entries.filter((e) => e.entry_date > range.to),
    ),
    photos,
    stock,
    target,
  });
  const sheets = reportSheets({
    range,
    comparison,
    today: TODAY,
    report,
    expenses,
    earlier: [],
    sold,
    soldTotals: { now: [], before: [] },
    balances: BALANCES,
    photos,
    billUrl: (id) => `https://retreat.example/finance/bill/${id}`,
    sheet,
    target,
  });
  return { sheet, sheets };
}
type Plain = { value?: unknown } | null;
const rowsOf = (sheet: ReportSheet) =>
  sheet.data.map((row) => row.map((cell) => (cell as Plain)?.value));

describe("the file of one day", () => {
  let sheets: ReportSheet[];
  const rows = (name: string) =>
    rowsOf(sheets.find(({ sheet }) => sheet === name)!);
  const row = (name: string, label: string) =>
    rows(name).find((cells) => cells[0] === label);

  beforeEach(async () => {
    ({ sheets } = await fileOf(
      { date: "2026-12-23" },
      { ...STOCK, days: ["2026-12-23"] },
    ));
  });

  it("has the four parts of the paper report, then the items", () => {
    expect(sheets.map(({ sheet }) => sheet)).toEqual([
      "Báo cáo quỹ",
      "Chi tiết thu",
      "Chi tiết chi",
      "Hàng tồn",
      "Món đã bán",
      "Món đã mua",
      "Chưa chi",
    ]);
  });

  it("starts with the funds from morning to evening", () => {
    const [resort, title, note] = rows("Báo cáo quỹ");
    expect([resort[0], title[0]]).toEqual([
      "Retreat Tây Ninh",
      "Báo cáo resort ngày 23/12/2026",
    ]);
    expect(note[0]).toContain("Thứ Tư. Xuất ngày 24/12/2026");
    expect(row("Báo cáo quỹ", "Quỹ")).toEqual([
      "Quỹ",
      "Số dư đầu ngày",
      "Thu",
      "Chi",
      "Số dư cuối ngày",
    ]);
    expect(row("Báo cáo quỹ", "Tổng các quỹ")).toEqual([
      "Tổng các quỹ",
      16_000_000,
      2_300_000,
      700_000,
      17_600_000,
    ]);
    // Nothing was written down the day before.
    expect(rows("Báo cáo quỹ").flat()).toContain(
      "Chưa ghi khoản nào ngày 22/12/2026.",
    );
  });

  it("puts every income in the column of its fund, with its bill", () => {
    const [, , head, ...lines] = rows("Chi tiết thu");
    expect(head).toEqual([
      "STT",
      "Số phiếu",
      "Nội dung",
      "Nguồn thu",
      "Quỹ tiền mặt",
      "TK công ty",
      "Tổng cộng",
      "Hóa đơn",
      "Phương thức",
      "Các món",
    ]);
    expect(lines[0].slice(4)).toEqual([
      0,
      2_000_000,
      2_000_000,
      "Xem hóa đơn",
      "Chuyển khoản",
      "2 lon Bia Tiger, 1 Lẩu",
    ]);
    expect(lines.at(-1)!.slice(4, 7)).toEqual([300_000, 2_000_000, 2_300_000]);
    expect(sheets[1].links).toEqual([
      { cell: "H4", url: "https://retreat.example/finance/bill/2" },
    ]);
  });

  it("needs no total beside one fund", () => {
    const [, , head, line, total] = rows("Chi tiết chi");
    expect(head.slice(4, 6)).toEqual(["Quỹ tiền mặt", "Hóa đơn"]);
    expect(line.slice(2)).toEqual([
      "Khoản 3",
      "Thực phẩm",
      700_000,
      "",
      "Chợ · Bếp",
      "2 kg Tôm",
    ]);
    expect(total[4]).toBe(700_000);
  });

  it("shows the stock from morning to evening", () => {
    expect(rows("Hàng tồn").slice(2, 5)).toEqual([
      [
        "Mặt hàng",
        "Đơn vị",
        "Tồn đầu ngày",
        "Nhập",
        "Xuất",
        "Tồn cuối ngày",
        "Giá trị tồn cuối",
        "Tức là",
        "Nhập, xuất vì",
      ],
      [
        "Đồ uống",
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        600_000,
        "",
        "",
      ],
      [
        "Bia Tiger",
        "lon",
        30,
        24,
        7.5,
        46.5,
        600_000,
        "1 thùng 22,5 lon",
        "Mua hàng 24, Bán hàng 7,5",
      ],
    ]);
  });
});

describe("the file of one week", () => {
  it("adds every day with what was left in the evening, and a chart", async () => {
    const { sheets } = await fileOf({ week: "2026-12-21" });
    expect(sheets.map(({ sheet }) => sheet)).toEqual([
      "Báo cáo quỹ",
      "Chi tiết thu",
      "Chi tiết chi",
      "Hàng tồn",
      "Tồn từng ngày",
      "Món đã bán",
      "Món đã mua",
      "Chưa chi",
      "Phân tích thu",
      "Phân tích chi",
    ]);
    const [funds, incomes] = sheets;
    const rows = rowsOf(funds);
    const first = rows.findIndex((row) => row[0] === "Từng ngày") + 1;
    expect(rows.slice(first, first + 5)).toEqual([
      ["Thứ Hai, 21/12/2026", 5_000_000, 0, 5_000_000, 16_000_000],
      ["Thứ Ba, 22/12/2026", 0, 0, 0, 16_000_000],
      ["Thứ Tư, 23/12/2026", 2_300_000, 700_000, 1_600_000, 17_600_000],
      ["Thứ Năm, 24/12/2026", 1_000_000, 0, 1_000_000, 18_600_000],
      ["Cả tuần", 8_300_000, 700_000, 7_600_000, 18_600_000],
    ]);
    // The chart points to these rows, counted from 1.
    expect(funds.chart!.rows).toEqual({ from: first + 1, to: first + 4 });
    expect(rows[first - 1].slice(1, 3)).toEqual(["Thu", "Chi"]);

    // What was left every evening; nothing for days without a figure.
    const evenings = rowsOf(
      sheets.find(({ sheet }) => sheet === "Tồn từng ngày")!,
    );
    expect(evenings[2].slice(0, 4)).toEqual([
      "Mặt hàng",
      "Đơn vị",
      "T2 21/12",
      "T3 22/12",
    ]);
    expect(evenings[4]).toEqual(["Bia Tiger", "lon", "", 30, 46.5, ""]);

    // One heading for every day that has incomes, with its total.
    const headings = rowsOf(incomes).filter((row) =>
      /^Thứ/.test(String(row[0])),
    );
    expect(headings.map((row) => [row[0], row[6]])).toEqual([
      ["Thứ Hai, 21/12/2026", 5_000_000],
      ["Thứ Tư, 23/12/2026", 2_300_000],
      ["Thứ Năm, 24/12/2026", 1_000_000],
    ]);
  });
});

describe("what the boss pays back (FR-F30)", () => {
  const owed: FinanceEntry = {
    ...entry("7", "expense", "2026-12-23", 900_000),
    department: "Vườn",
    account_id: "owed",
    account: "Sếp trả cuối tháng",
  };
  const file = (params: Record<string, string>) =>
    fileOf(params, STOCK, [...ALL, owed]);

  it("is listed, and leaves every balance as it was", async () => {
    const both: Array<Record<string, string>> = [
      { date: "2026-12-23" },
      { week: "2026-12-21" },
    ];
    for (const params of both) {
      const [without, { sheet }] = [await fileOf(params), await file(params)];
      expect(sheet.funds).toEqual(without.sheet.funds);
      expect(sheet.total).toEqual(without.sheet.total);
      // It takes from the profit, not from the funds.
      const spent = (of: typeof sheet) =>
        of.days.reduce((sum, { expense }) => sum + expense, 0);
      expect(spent(sheet)).toBe(spent(without.sheet) + 900_000);
      expect(sheet.days.map(({ closing }) => closing)).toEqual(
        without.sheet.days.map(({ closing }) => closing),
      );
      expect(sheet.days.at(-1)!.closing).toBe(sheet.total.closing);
      expect(sheet.beside).toEqual([{ name: "Vườn", total: 900_000 }]);
      expect(sheet.expense.total).toBe(1_600_000);
      expect(sheet.expense.columns.map(({ name }) => name)).toEqual([
        "Quỹ tiền mặt",
        "Sếp trả",
      ]);
    }
  });

  it("is said under the funds, and has a column of its own", async () => {
    const { sheets } = await file({ week: "2026-12-21" });
    const [funds, , expenses] = sheets;
    const text = rowsOf(funds).flat().join("|").replace(/\s/g, " ");
    expect(text).toContain("Không tính vào quỹ");
    expect(text).toContain("|Vườn|||900000|");
    // One result for all of the resort, and the days with everything that was spent (FR-D15).
    expect(text).not.toContain("Lãi lỗ theo bộ phận");
    expect(text).toContain("|Cả tuần|8300000|1600000|6700000|18600000|");
    const heads = rowsOf(expenses).find((row) => row[0] === "STT")!;
    expect(heads.slice(4, 7)).toEqual(["Quỹ tiền mặt", "Sếp trả", "Tổng cộng"]);
    const total = rowsOf(expenses).findLast((row) => row.includes(1_600_000))!;
    expect(total).toEqual(expect.arrayContaining([700_000, 900_000]));
  });
});

it("compares the chickens and the ducks, which have a result each (FR-D15)", async () => {
  const birds = (kind: FinanceEntry["kind"], amount: number, what: string) => ({
    ...entry(String(amount), kind, "2026-12-23", amount),
    category: kind === "income" ? what : "Con giống",
    department: kind === "income" ? null : what,
  });
  const { sheets } = await fileOf(
    { date: "2026-12-23" },
    NO_STOCK,
    [
      birds("income", 500_000, "Bán trứng vịt"),
      birds("expense", 200_000, "Nuôi vịt"),
      birds("expense", 900_000, "Nuôi gà"),
    ],
    "poultry",
  );
  const text = rowsOf(sheets[0]).flat().join("|").replace(/\s/g, " ");
  expect(text).toContain(
    "|Lãi lỗ theo bộ phận|Thu|Chi|Lãi / lỗ||Nuôi vịt|500000|200000|300000||Nuôi gà|0|900000|-900000||Cộng tất cả|500000|1100000|-600000|",
  );
});

it("adds up what the boss pays back for two departments in one line (FR-F30)", async () => {
  const owed = (amount: number, department: string) => ({
    ...entry(String(amount), "expense", "2026-12-23", amount),
    department,
    account: "Sếp trả cuối tháng",
  });
  const { sheets } = await fileOf(
    { date: "2026-12-23" },
    NO_STOCK,
    [owed(200_000, "Nuôi vịt"), owed(900_000, "Nuôi gà")],
    "poultry",
  );
  const lines = rowsOf(sheets[0]).filter((row) =>
    row.includes("Trong đó sếp trả cuối tháng"),
  );
  expect(lines).toHaveLength(1);
  expect(lines[0]).toContain(1_100_000);
});

describe("the file of the fish, which have no funds (FR-F29)", () => {
  const fish = (more: Partial<FinanceEntry>, amount: number): FinanceEntry => ({
    ...entry(String(amount), "income", "2026-12-23", amount),
    category: "Bán cá",
    account_id: "sold",
    account: "Tiền bán cá",
    ...more,
  });
  const spent: Partial<FinanceEntry> = {
    kind: "expense",
    category: "Thức ăn cá",
    department: "Ao cá",
    payment_method: null,
  };
  const FISH = [
    fish({}, 80_000_000),
    fish({ payment_method: "Chuyển khoản" }, 9_000_000),
    fish(spent, 1_000_000),
    fish(
      { ...spent, account_id: "owed", account: "Sếp trả cuối tháng" },
      5_000_000,
    ),
  ];

  it("says what came in, was spent and is left, never a balance", async () => {
    for (const params of [
      { date: "2026-12-23" },
      { week: "2026-12-21" },
    ] as Array<Record<string, string>>) {
      const { sheets } = await fileOf(params, NO_STOCK, FISH, "fish");
      expect(sheets[0].sheet).toBe("Báo cáo thu chi");
      const text = rowsOf(sheets[0]).flat().join("|").replace(/\s/g, " ");
      expect(text).toContain("Báo cáo tôm, cá");
      expect(text).toContain("|Tổng thu|89000000|2|");
      expect(text).toContain("|Tổng chi|6000000|2|");
      expect(text).toContain("|Trong đó sếp trả cuối tháng|5000000|");
      expect(text).toContain("|Lãi / lỗ (thu − chi)|83000000|");
      expect(text).not.toMatch(/quỹ|số dư/i);
    }
  });

  it("tells incomes apart by how they were paid, expenses by who paid", async () => {
    const { sheets } = await fileOf(
      { date: "2026-12-23" },
      NO_STOCK,
      FISH,
      "fish",
    );
    const heads = (name: string) =>
      rowsOf(sheets.find(({ sheet }) => sheet === name)!).find(
        (row) => row[0] === "STT",
      )!;
    expect(heads("Chi tiết thu").slice(4, 7)).toEqual([
      "Chuyển khoản",
      "Tiền mặt",
      "Tổng cộng",
    ]);
    expect(heads("Chi tiết chi").slice(4, 7)).toEqual([
      "Tiền bán cá",
      "Sếp trả cuối tháng",
      "Tổng cộng",
    ]);
    expect(heads("Chi tiết chi")).toContain("Nhà cung cấp");
    const file = await writeXlsxFile(sheets, {
      features: [chartFeature, linksFeature, sheetXmlFeature],
    }).toBuffer();
    expect(file.subarray(0, 2).toString()).toBe("PK");
  });
});

it("sets what came in against the pay, in the first sheet (FR-D17)", async () => {
  const { sheets } = await fileOf(
    { date: "2026-12-23" },
    NO_STOCK,
    ALL,
    "resort",
    {
      whole: {
        name: "Tháng 12/2026",
        income: 90_000_000,
        spent: 42_000_000,
        pay: 64_000_000,
        payOf: "Lương cả tháng của 8 người",
      },
      passed: "đã qua 23 trên 31 ngày",
      since: null,
      ahead: { days: 8, each: 2_000_000 },
      part: {
        name: "Ngày 23/12",
        income: 7_300_000,
        spent: 300_000,
        pay: 4_000_000,
        payOf: "Lương một ngày",
      },
      months: [],
      days: [],
      pay: [],
      notes: ["Lương tháng 12/2026 chưa chốt."],
    },
  );
  const rows = rowsOf(sheets[0]);
  const at = rows.findIndex(([name]) => name === "Mục tiêu doanh thu");
  expect(rows.slice(at, at + 9).map((row) => row.slice(0, 3))).toEqual([
    ["Mục tiêu doanh thu", "Tháng 12/2026", "Ngày 23/12"],
    ["Đã thu", 90_000_000, 7_300_000],
    ["Đã chi", 42_000_000, 300_000],
    ["Đã có (thu − chi)", 48_000_000, 7_000_000],
    ["Cần có để trả lương", 64_000_000, 4_000_000],
    ["Dư / thiếu", -16_000_000, 3_000_000],
    [
      expect.stringMatching(/^Tháng 12\/2026 còn thiếu 16\.000\.000.₫ nữa mới/),
      undefined,
      undefined,
    ],
    [
      expect.stringMatching(
        /^8 ngày còn lại, mỗi ngày thu phải hơn chi 2\.000\.000/,
      ),
      undefined,
      undefined,
    ],
    [
      "Tháng 12/2026 đã qua 23 trên 31 ngày. Cần có: lương cả tháng của 8 người, và lương một ngày. Lương tháng 12/2026 chưa chốt.",
      undefined,
      undefined,
    ],
  ]);
});

it("groups the columns by kind of fund when there are many", () => {
  const many = Array.from({ length: 5 }, (_, i) => ({
    ...balance(i === 0 ? "cash" : `bank${i}`, `Quỹ ${i}`, 100),
  }));
  const entries = many.map(({ id }, i) => ({
    ...entry(String(i), "income", "2026-12-23", 10 * (i + 1)),
    account_id: id,
  }));
  const sheet = periodSheet({
    range: parseRange({ date: "2026-12-23" }, TODAY),
    report: { book: "resort", entries, days: [] },
    expenses: [],
    sold: {},
    funds: fundsOf(many, entries, []),
    photos: {},
    stock: NO_STOCK,
    target: null,
  });
  expect(sheet.income.columns.map(({ name }) => name)).toEqual([
    "Tiền mặt",
    "Ngân hàng",
  ]);
});

it("can be written as a file, also for a day without anything", async () => {
  for (const [params, stock] of [
    [{ date: "2026-12-23" }, STOCK],
    [{ week: "2026-12-21" }, STOCK],
    [{ date: "2026-12-22" }, NO_STOCK],
    [{ week: "2030-01-07" }, { ...STOCK, lines: [] }],
  ] as Array<[Record<string, string>, PeriodStock]>) {
    const { sheets } = await fileOf(params, stock);
    const file = await writeXlsxFile(sheets, {
      features: [chartFeature, linksFeature, sheetXmlFeature],
    }).toBuffer();
    expect(file.subarray(0, 2).toString()).toBe("PK");
  }
});
