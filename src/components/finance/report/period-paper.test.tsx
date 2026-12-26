import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PaperActions } from "@/components/finance/report/paper-actions";
import { PeriodPaper } from "@/components/finance/report/period-paper";
import { fundsOf } from "@/lib/finance/funds";
import { periodSheet } from "@/lib/finance/period-sheet";
import { parseRange } from "@/lib/finance/range";
import type {
  AccountBalance,
  ExpenseRow,
  FinanceEntry,
} from "@/lib/finance/types";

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
} as AccountBalance;

const paper = (params: Record<string, string>, entries = ENTRIES) => {
  const sheet = periodSheet({
    range: parseRange(params, TODAY),
    report: { entries, days: [] },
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
    sold: {},
    funds: fundsOf([CASH], entries, []),
    photos: { "2": ["photo"] },
    stock: [],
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
  });

  it("leads to the photos of a bill, where there are any (FR-F26)", () => {
    paper({ date: "2026-12-23" });
    const links = screen.getAllByRole("link", { name: "Xem hóa đơn" });
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/finance/bill/2",
    ]);
  });

  it("is still a whole page for a day without anything", () => {
    paper({ date: "2026-12-23" }, []);
    expect(screen.getByRole("article")).toHaveTextContent("6.300.000");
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
