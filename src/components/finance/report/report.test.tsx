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
import { ReportBar } from "@/components/finance/report/report-bar";
import { ReportPeriod } from "@/components/finance/report/report-period";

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
      <Delta current={100_000_000} previous={-1_000_000} as="money" />,
    );
    expect(container.firstChild).toHaveTextContent("+101 tr");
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
