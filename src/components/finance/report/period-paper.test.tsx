import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PaperActions } from "@/components/finance/report/paper-actions";
import { PeriodPaper } from "@/components/finance/report/period-paper";
import type { FinanceBook } from "@/lib/finance/books";
import { fundsOf } from "@/lib/finance/funds";
import { periodSheet } from "@/lib/finance/period-sheet";
import { parseRange } from "@/lib/finance/range";
import type { RevenueTarget } from "@/lib/finance/target";
import type {
  AccountBalance,
  ExpenseRow,
  FinanceEntry,
  SoldItems,
} from "@/lib/finance/types";
import type { PeriodStock, StockLine } from "@/lib/inventory/report";

vi.mock("@/lib/finance/export-client", () => ({
  downloadReport: async () => "Máy chủ chưa trả lời.",
}));

const TODAY = "2026-12-24";
const entry = (
  id: string,
  kind: "income" | "expense",
  amount: number,
  description: string,
): FinanceEntry => ({
  id,
  kind,
  number: `P-${id}`,
  entry_date: "2026-12-23",
  amount,
  category: kind === "income" ? "Nhà hàng" : "Thực phẩm",
  department: null,
  payment_method: "Tiền mặt",
  account_id: "cash",
  account: "Quỹ tiền mặt",
  description,
});
const ENTRIES = [
  entry("1", "income", 2_000_000, "Bàn 5"),
  entry("2", "expense", 700_000, "Đi chợ"),
];
const CASH = {
  id: "cash",
  name: "Quỹ tiền mặt",
  kind: "cash",
  is_active: true,
  balance: 6_300_000,
  short: 0,
} as AccountBalance;

const line = (change: Partial<StockLine>): StockLine => ({
  item_id: "tiger",
  name: "Bia Tiger",
  sku: "T",
  category: "Đồ uống",
  unit: "lon",
  opening_quantity: 30,
  opening_value: 0,
  in_quantity: 24,
  in_value: 0,
  out_quantity: 8,
  out_value: 0,
  closing_quantity: 46,
  closing_value: 600_000,
  why: "Mua hàng 24, Bán hàng 8",
  packs: "1 thùng 22 lon",
  evenings: [46],
  ...change,
});
const NO_STOCK: PeriodStock = { start: null, days: [], lines: [] };

const paper = (
  params: Record<string, string>,
  entries = ENTRIES,
  {
    stock = NO_STOCK,
    sold = {},
    book = "resort",
    target = null,
  }: {
    stock?: PeriodStock;
    sold?: SoldItems;
    book?: FinanceBook;
    target?: RevenueTarget | null;
  } = {},
) => {
  const sheet = periodSheet({
    range: parseRange(params, TODAY),
    report: { book, entries, days: [] },
    expenses: [
      {
        id: "9",
        items: [],
        status: "draft",
        void_reason: null,
        amount: 90_000,
        expense_date: "2026-12-23",
      },
    ] as unknown as ExpenseRow[],
    sold,
    funds: fundsOf(book === "resort" ? [CASH] : [], entries, []),
    photos: { "2": ["photo"] },
    stock,
    target,
  });
  render(<PeriodPaper sheet={sheet} today={TODAY} />);
};

describe("PeriodPaper (FR-D12)", () => {
  it("shows the funds, both sides and what is still owed", () => {
    paper({ date: "2026-12-23" });
    const page = screen.getByRole("article");
    expect(page).toHaveTextContent("Thứ Tư");
    for (const text of ["5.000.000", "2.000.000", "700.000", "6.300.000"]) {
      expect(page).toHaveTextContent(text);
    }
    expect(within(page).getByText("Bàn 5")).toBeInTheDocument();
    expect(page).toHaveTextContent("90.000");
    expect(page).toHaveTextContent("Lãi trong ngày1.300.000");
  });

  it("numbers its parts one after another, with and without results", () => {
    const titles = () =>
      screen
        .getAllByRole("heading", { level: 3 })
        .map(({ textContent }) => textContent);
    // The resort is one business: its only result is the one at the top (FR-D14).
    paper({ date: "2026-12-23" });
    expect(titles()).toEqual([
      "1. Báo cáo quỹ",
      "2. Chi tiết thu tiền",
      "3. Chi tiết chi tiền",
    ]);
    cleanup();
    paper(
      { date: "2026-12-23" },
      [
        { ...ENTRIES[0], category: "Bán vịt" },
        { ...ENTRIES[1], department: "Nuôi gà" },
      ],
      { book: "poultry" },
    );
    expect(titles()).toEqual([
      "1. Lãi lỗ",
      "2. Chi tiết thu tiền",
      "3. Chi tiết chi tiền",
    ]);
    cleanup();
    paper({ date: "2026-12-23" }, [ENTRIES[0]]);
    expect(titles()).toEqual([
      "1. Báo cáo quỹ",
      "2. Chi tiết thu tiền",
      "3. Chi tiết chi tiền",
    ]);
  });

  it("has no funds for the fish: how it was paid, and by whom (FR-F29)", () => {
    const lot = {
      ...entry("3", "income", 90_000_000, "Bán cá đợt 1"),
      category: "Bán cá",
      payment_method: "Chuyển khoản",
      account_id: "own",
      account: "Tiền bán cá",
    };
    const feed = {
      ...entry("4", "expense", 6_000_000, "Cám cá"),
      category: "Thức ăn cá",
      department: "Ao cá",
      account_id: "owed",
      account: "Sếp trả cuối tháng",
    };
    const ice = {
      ...feed,
      id: "5",
      description: "Nước đá",
      amount: 200_000,
      account_id: "own",
      account: "Tiền bán cá",
    };
    paper(
      { date: "2026-12-23" },
      [lot, { ...lot, id: "6", payment_method: "Tiền mặt" }, feed, ice],
      { book: "fish" },
    );
    const page = screen.getByRole("article");
    const text = page.textContent!.replace(/\s/g, " ");
    expect(text).toContain("Báo cáo tôm, cá ngày 23/12/2026");
    expect(text).toContain("Lãi trong ngày173.800.000");
    expect(text).toContain("Trong phần chi có 6.000.000 ₫ sếp trả cuối tháng.");
    expect(text).not.toMatch(/quỹ|Số dư|Ao cá/i);
    expect(
      screen
        .getAllByRole("heading", { level: 3 })
        .map(({ textContent }) => textContent),
    ).toEqual(["1. Chi tiết thu tiền", "2. Chi tiết chi tiền"]);
    for (const name of ["Chuyển khoản", "Tiền mặt", "Tiền bán cá", "Sếp trả"]) {
      expect(
        within(page).getByRole("columnheader", {
          name: new RegExp(`^${name}`),
        }),
      ).toBeInTheDocument();
    }
  });

  it("says when the bank paid for the cash fund (FR-F31)", () => {
    const paid = {
      ...ENTRIES[1],
      instead_of_cash: true,
      account: "TK ngân hàng",
    };
    paper({ date: "2026-12-23" }, [ENTRIES[0], paid]);
    const text = screen.getByRole("article").textContent!.replace(/\s/g, " ");
    expect(text).toContain("TK ngân hàng (thay tiền mặt)");
    expect(text).toContain(
      "Tiền mặt không đủ nên 1 khoản chi, 700.000 ₫, tính vào TK ngân hàng.",
    );
  });

  it("says what the boss pays back, beside the funds (FR-F30)", () => {
    const owed = {
      ...entry("3", "expense", 900_000, "Khăn tắm"),
      department: "Buồng phòng",
      account_id: "owed",
      account: "Sếp trả cuối tháng",
    };
    paper({ date: "2026-12-23" }, [...ENTRIES, owed]);
    const page = screen.getByRole("article");
    const text = page.textContent!.replace(/\s/g, " ");
    expect(text).toContain("Không tính vào quỹ: 900.000 ₫");
    // The profit counts it, the funds do not (FR-D15).
    expect(text).toContain("Chi1.600.000Lãi trong ngày400.000");
    expect(text).toContain("6.300.000");
    expect(within(page).getByText("Khăn tắm")).toBeInTheDocument();
    expect(
      within(page).getByRole("columnheader", { name: "Sếp trả" }),
    ).toBeInTheDocument();
  });

  it("leads to the photos of a bill, where there are any (FR-F26)", () => {
    paper({ date: "2026-12-23" });
    const links = screen.getAllByRole("link", { name: "Xem hóa đơn" });
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/finance/bill/2",
    ]);
  });

  const SOLD = {
    "1": [
      { name: "Lẩu cá lăng", quantity: 1, unit: "nồi", unit_price: 1_900_000 },
      { name: "Bia Tiger", quantity: 8, unit: "lon", unit_price: 25_000 },
      { name: "Trà đá", quantity: 2, unit: "", unit_price: 0 },
      { name: "Giảm giá", quantity: 1, unit: "", unit_price: -100_000 },
    ],
  };

  it("lists every dish of a day with its quantity, price and amount", () => {
    paper({ date: "2026-12-23" }, ENTRIES, { sold: SOLD });
    const row = (name: string) => screen.getByText(name).closest("tr")!;
    // The amount is in the column of the fund, and once more for a phone.
    expect(row("Bia Tiger")).toHaveTextContent(
      /^Bia Tiger8 lon × 25\.000200\.000200\.000$/,
    );
    // Nothing is said of the price of what was free.
    expect(row("Trà đá")).toHaveTextContent(/^Trà đáSL 2––$/);
    expect(row("Giảm giá")).toHaveTextContent(/^Giảm giá-100\.000-100\.000$/);
    // The total counts the bill, not its dishes once more.
    expect(row("Tổng thu · 1 khoản")).toHaveTextContent("2.000.000");
  });

  it("keeps a week short: names only, and a way to each day", () => {
    paper({ week: "2026-12-21" }, ENTRIES, { sold: SOLD });
    expect(
      screen.getByText("1 nồi Lẩu cá lăng, 8 lon Bia Tiger, 2 Trà đá"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Lẩu cá lăng")).not.toBeInTheDocument();
    const [day] = screen.getAllByRole("link", { name: "Thứ Tư, 23/12/2026" });
    expect(day).toHaveAttribute(
      "href",
      "/finance/reports/sheet?date=2026-12-23",
    );
  });

  it("says what is left of every item in the evening, and why it moved", () => {
    const stock = {
      start: "2026-12-20",
      days: ["2026-12-23"],
      lines: [
        line({}),
        line({
          item_id: "sting",
          name: "Sting",
          in_quantity: 0,
          closing_quantity: 21,
          closing_value: 0,
          packs: "",
          why: "",
        }),
        line({
          item_id: "cola",
          name: "Coca",
          closing_quantity: 0,
          closing_value: 0,
        }),
      ],
    };
    paper({ date: "2026-12-23" }, ENTRIES, { stock });
    const row = (name: string) => screen.getByText(name).closest("tr")!;
    expect(row("Bia Tiger")).toHaveTextContent("Mua hàng 24, Bán hàng 8");
    expect(row("Bia Tiger")).toHaveTextContent("1 thùng 22 lon");
    expect(row("Bia Tiger")).toHaveTextContent("46");
    expect(row("Coca")).toHaveTextContent("Hết");
    // An item without a price is not worth nothing.
    expect(screen.getByRole("article")).toHaveTextContent(
      "Chưa tính Sting: chưa có giá mua.",
    );
  });

  it("shows what was left every evening of a week", () => {
    const stock = {
      start: "2026-12-22",
      days: ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"],
      lines: [line({ opening_quantity: 0, evenings: [null, 24, 24, 0] })],
    };
    paper({ week: "2026-12-21" }, ENTRIES, { stock });
    const row = screen.getAllByText("Bia Tiger")[0].closest("tr")!;
    const cells = within(row)
      .getAllByRole("cell")
      .map((c) => c.textContent);
    expect(cells).toEqual([
      "Bia Tiger (lon)",
      "",
      "24",
      "24",
      "Hết",
      "24",
      "8",
    ]);
    // What moved stands out from what only stayed.
    expect(within(row).getAllByText("24")[0]).toHaveClass("font-semibold");
    expect(within(row).getAllByText("24")[1]).not.toHaveClass("font-semibold");
  });

  it("says since when the stock is written down, instead of leaving it out", () => {
    paper({ date: "2026-12-23" }, ENTRIES, {
      stock: { start: "2026-12-26", days: ["2026-12-23"], lines: [] },
    });
    expect(screen.getByRole("article")).toHaveTextContent(
      "Kho được ghi từ ngày 26/12/2026, nên ngày này chưa có số tồn.",
    );
  });

  it("is still a whole page for a day without anything", () => {
    paper({ date: "2026-12-23" }, []);
    expect(screen.getByRole("article")).toHaveTextContent("6.300.000");
  });
});

describe("the revenue target (FR-D17)", () => {
  const TARGET: RevenueTarget = {
    whole: {
      name: "Tháng 12/2026",
      income: 90_600_000,
      spent: 40_600_000,
      pay: 62_000_000,
      payOf: "Lương cả tháng của 8 người",
    },
    passed: "đã qua 23 trên 31 ngày",
    since: null,
    ahead: { days: 8, each: 1_500_000 },
    part: {
      name: "Ngày 23/12",
      income: 1_500_000,
      spent: 2_000_000,
      pay: 2_000_000,
      payOf: "Lương một ngày",
    },
    months: [],
    days: [],
    pay: [],
    notes: ["Lương tháng 12/2026 đã chốt công.", "Ghi chú thứ hai."],
  };

  it("stands after the funds: what is missing, the day by itself, and what to do", () => {
    paper({ date: "2026-12-23" }, ENTRIES, { target: TARGET });
    expect(
      screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent),
    ).toEqual([
      "1. Báo cáo quỹ",
      "2. Mục tiêu doanh thu",
      "3. Chi tiết thu tiền",
      "4. Chi tiết chi tiền",
    ]);
    const part = screen
      .getByRole("heading", { name: "2. Mục tiêu doanh thu" })
      .closest("section")!;
    for (const words of [
      "Tháng 12/2026, đã qua 23 trên 31 ngày",
      "Còn thiếu 12.000.000 ₫",
      "Đã có 80,6%50.000.000 ₫Thu 90.600.000 trừ chi 40.600.000",
      "Cần có62.000.000 ₫Lương cả tháng của 8 người",
      // A loss in words, never with a minus.
      "Riêng ngày 23/12Thiếu 2.500.000 ₫Chi hơn thu 500.000, lương một ngày là 2.000.000.",
      "8 ngày còn lại, mỗi ngày cần1.500.000 ₫Là số tiền thu phải hơn chi.",
      "Lương tháng 12/2026 đã chốt công. Ghi chú thứ hai.",
    ]) {
      expect(part).toHaveTextContent(words);
    }
    expect(part).not.toHaveTextContent("-");
  });

  it("is left out for who may not read the pay, without a gap in the numbers", () => {
    paper({ date: "2026-12-23" });
    expect(screen.queryByText(/Mục tiêu/)).toBeNull();
    expect(
      screen.getByRole("heading", { name: "2. Chi tiết thu tiền" }),
    ).toBeInTheDocument();
  });
});

describe("PaperActions", () => {
  it("names the PDF after the period, and puts the title back", () => {
    document.title = "Bản in";
    let printedAs = "";
    window.print = () => {
      printedAs = document.title;
      window.dispatchEvent(new Event("afterprint"));
    };
    render(
      <PaperActions
        backHref="/finance/reports?date=2026-12-23"
        query="date=2026-12-23"
        fileName="Báo cáo thu chi ngày 23.12.2026"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "In / lưu PDF" }));
    expect(printedAs).toBe("Báo cáo thu chi ngày 23.12.2026");
    expect(document.title).toBe("Bản in");
  });

  it("says why the Excel file did not come", async () => {
    render(<PaperActions backHref="/" query="" fileName="" />);
    fireEvent.click(screen.getByRole("button", { name: "Excel" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Máy chủ chưa trả lời.",
    );
  });
});
