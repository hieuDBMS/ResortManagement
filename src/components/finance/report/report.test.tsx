import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BreakdownCard } from "@/components/finance/report/breakdown-card";
import { Delta } from "@/components/finance/report/delta";
import { MoneyFlowCard } from "@/components/finance/report/money-flow";
import { MonthTable } from "@/components/finance/report/month-table";
import { ReportBar } from "@/components/finance/report/report-bar";
import { ReportPeriod } from "@/components/finance/report/report-period";
import { SourceMonthsCard } from "@/components/finance/report/source-months";
import { moneyFlow } from "@/lib/finance/analysis";

const nav = vi.hoisted(() => ({ search: "", push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ push: nav.push }),
}));

afterEach(() => {
  cleanup();
  nav.push.mockClear();
});

const hrefOf = (name: string) =>
  screen.getByRole("link", { name }).getAttribute("href");

describe("ReportPeriod", () => {
  const period = (search: string) => {
    nav.search = search;
    render(<ReportPeriod today="2026-12-18" />);
  };
  const openDialog = (label: RegExp) =>
    fireEvent.click(screen.getByRole("button", { name: label }));
  const pick = (name: string) =>
    fireEvent.click(screen.getByRole("button", { name }));
  // Radix tabs change on mouse down.
  const pickKind = (name: string) =>
    fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });
  const opened = (query: string) =>
    expect(nav.push).toHaveBeenCalledWith(`/finance/reports?${query}`, {
      scroll: false,
    });

  it("links to the neighbours and keeps the comparison and the part", () => {
    period("quarter=2026-Q1&compare=yoy&view=ngay");
    expect(screen.getByText("Quý 1/2026")).toBeInTheDocument();
    expect(hrefOf("Kỳ trước")).toBe(
      "/finance/reports?quarter=2025-Q4&compare=yoy&view=ngay",
    );
    expect(hrefOf("Kỳ sau")).toBe(
      "/finance/reports?quarter=2026-Q2&compare=yoy&view=ngay",
    );
  });

  it("opens a quarter from a month, starting at the quarter it is in", () => {
    period("month=2025-05");
    openDialog(/Tháng 5\/2025/);
    pickKind("Quý");
    // The calendar shows the year on screen, not this one.
    pick("Quý 3");
    opened("quarter=2025-Q3");
  });

  it("opens one day from a month (FR-D12)", () => {
    period("month=2026-11");
    openDialog(/Tháng 11\/2026/);
    pickKind("Ngày");
    pick("Thứ Ba, 17/11/2026");
    opened("date=2026-11-17");
  });

  it("opens the week that a day is in", () => {
    period("date=2026-12-10");
    openDialog(/10\/12/);
    pickKind("Tuần");
    pick("Tuần 30/11 – 06/12/2026");
    opened("week=2026-11-30");
  });

  it("goes back to the current period", () => {
    period("quarter=2026-Q1&compare=yoy");
    openDialog(/Quý 1\/2026/);
    pick("Xem quý này");
    opened("quarter=2026-Q4&compare=yoy");
  });

  it("opens custom dates", () => {
    period("from=2026-11-01&to=2026-11-10");
    openDialog(/01\/11 – 10\/11/);
    fireEvent.change(screen.getByLabelText("Đến ngày"), {
      target: { value: "2026-11-20" },
    });
    pick("Xem");
    opened("from=2026-11-01&to=2026-11-20");
  });

  it("offers the comparison too, where the bar has no room for it", () => {
    period("month=2026-12");
    openDialog(/Tháng 12\/2026/);
    const compare = screen.getByRole("group", { name: "So sánh với" });
    fireEvent.click(within(compare).getByRole("button", { name: "Năm trước" }));
    opened("month=2026-12&compare=yoy");
  });
});

describe("ReportBar", () => {
  it("names the part on screen and links to the others", () => {
    nav.search = "month=2026-11&view=ngay";
    render(<ReportBar today="2026-12-18" />);
    expect(screen.getByRole("link", { name: "Theo ngày" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(hrefOf("Tổng quan")).toBe("/finance/reports?month=2026-11");
    expect(hrefOf("Phân tích")).toBe(
      "/finance/reports?month=2026-11&view=phan-tich",
    );
    expect(screen.getByText("So với tháng 10/2026")).toBeInTheDocument();
  });
});

describe("Delta", () => {
  it("is red when spending goes up and green when income does", () => {
    const { container, rerender } = render(
      <Delta current={150} previous={100} upIsGood={false} />,
    );
    expect(container.firstChild).toHaveTextContent("+50%");
    expect(container.firstChild).toHaveClass("text-destructive");
    rerender(<Delta current={150} previous={100} />);
    expect(container.firstChild).toHaveClass("text-success");
  });

  it("shows money for figures that cross zero, and 'mới' without a base", () => {
    const { container, rerender } = render(
      <Delta current={100_000_000} previous={-1_000_000} as="result" />,
    );
    expect(container.firstChild).toHaveTextContent("tốt hơn 101 tr");
    rerender(<Delta current={5} previous={0} />);
    expect(container.firstChild).toHaveTextContent("mới");
  });
});

describe("BreakdownCard", () => {
  it("opens a row to show the entries behind it", () => {
    render(
      <BreakdownCard
        title="Tiền chi vào đâu"
        color="red"
        views={[
          {
            name: "Hạng mục",
            rows: [
              {
                label: "Điện, nước, gas",
                value: 900,
                share: 1,
                change: null,
                count: 3,
                top: [
                  {
                    id: "1",
                    number: "PC-2612-0001",
                    entry_date: "2026-12-05",
                    amount: 800,
                    description: "Tiền điện tháng 11",
                  },
                ],
              },
            ],
          },
        ]}
      />,
    );
    expect(screen.queryByText("Tiền điện tháng 11")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Điện, nước, gas/ }));
    expect(screen.getByText("Tiền điện tháng 11")).toBeInTheDocument();
    expect(screen.getByText(/Và 2 khoản nhỏ hơn/)).toBeInTheDocument();
  });
});

describe("MoneyFlowCard", () => {
  const expenses = [{ label: "Khác", value: 40_000_000 }];

  it("starts with the sources when there are several (FR-F24)", () => {
    render(
      <MoneyFlowCard
        steps={moneyFlow(
          [
            { label: "Tiền phòng", value: 75_000_000 },
            { label: "Khác", value: 25_000_000 },
          ],
          expenses,
        )}
      />,
    );
    expect(screen.getByText("Tiền từ đâu, đi đâu")).toBeInTheDocument();
    const rows = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(rows).toHaveLength(5);
    expect(rows[0]).toMatch(/^Tiền phòng75 tr75%/);
    // A source and a category can have the same name.
    expect(rows[1]).toMatch(/^Khác25 tr25%/);
    expect(rows[3]).toMatch(/^Khác−40 tr40%/);
    expect(rows[4]).toMatch(/^Lãi60 tr60%/);
  });

  it("does not repeat the total for a single source", () => {
    render(
      <MoneyFlowCard
        steps={moneyFlow([{ label: "Tiền phòng", value: 100 }], expenses)}
      />,
    );
    expect(screen.getByText("Tiền đi đâu")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent(/^Tổng thu/);
  });
});

describe("MonthTable", () => {
  const matrix = {
    months: ["T11/2026", "T12/2026"],
    income: [
      { label: "Tiền phòng", values: [169e6, 160.4e6], total: 329.4e6 },
      { label: "Bán lúa", values: [0, 31e6], total: 31e6 },
    ],
    expense: [{ label: "Thực phẩm", values: [119.3e6, 93e6], total: 212.3e6 }],
    totals: {
      income: { label: "Tổng thu", values: [169e6, 191.4e6], total: 360.4e6 },
      expense: { label: "Tổng chi", values: [119.3e6, 93e6], total: 212.3e6 },
      net: {
        label: "Lãi / lỗ (thu − chi)",
        values: [49.7e6, 98.4e6],
        total: 148.1e6,
      },
    },
    beforeCapital: null,
  };

  it("has a column for every month and one for all of them", () => {
    render(<MonthTable matrix={matrix} />);
    expect(screen.getAllByRole("columnheader")).toHaveLength(3);
    // In millions where there is little room, in full where there is more.
    const rice = screen.getByRole("row", { name: /^Bán lúa/ });
    expect(within(rice).getAllByRole("cell")).toHaveLength(3);
    expect(rice).toHaveTextContent("Bán lúa––3131.000.0003131.000.000");
  });

  it("says when older months are out of view", () => {
    render(<MonthTable matrix={matrix} />);
    const table = screen.getByRole("region", {
      name: "Bảng thu chi theo tháng",
    });
    expect(table).not.toHaveAttribute("data-more");
    table.scrollLeft = 55;
    fireEvent.scroll(table);
    expect(table).toHaveAttribute("data-more");
    table.scrollLeft = 0;
    fireEvent.scroll(table);
    expect(table).not.toHaveAttribute("data-more");
  });
});

describe("SourceMonthsCard (FR-F24)", () => {
  const months = Array.from({ length: 12 }, (_, i) => `T${i + 1}`);
  const only = (label: string, amounts: Record<number, number>) => {
    const values = months.map((_, i) => amounts[i + 1] ?? 0);
    return { label, values, total: values.reduce((sum, v) => sum + v, 0) };
  };
  const rice = only("Bán lúa", { 4: 38_000_000, 8: 45_000_000 });
  const rooms = only("Tiền phòng", { 1: 90_000_000, 12: 160_000_000 });

  it("says which months brought money, and colours the best one most", () => {
    render(<SourceMonthsCard rows={[rooms, rice]} months={months} />);
    const row = screen.getByRole("img", {
      name: "Bán lúa, 12 tháng 83 tr: T4 38 tr, T8 45 tr",
    });
    const [january, , , april, , , , august] = [...row.children].map(
      (cell) => (cell as HTMLElement).style.background,
    );
    expect(january).toBe("");
    expect(april).not.toBe("");
    expect(august).toContain("64%");
  });

  it("reads out the month under the finger", () => {
    render(<SourceMonthsCard rows={[rooms, rice]} months={months} />);
    const row = screen.getByRole("img", { name: /^Bán lúa/ });
    fireEvent.keyDown(row, { key: "ArrowLeft" });
    expect(row.closest("li")).toHaveTextContent("T12: 0 ₫");
    for (let i = 0; i < 4; i++) fireEvent.keyDown(row, { key: "ArrowLeft" });
    expect(row.closest("li")).toHaveTextContent("T8: 45.000.000 ₫");
  });

  it("stays away when one source makes up everything", () => {
    const { container } = render(
      <SourceMonthsCard rows={[rooms]} months={months} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
