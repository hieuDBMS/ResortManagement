import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BreakdownCard } from "@/components/finance/report/breakdown-card";
import { Delta } from "@/components/finance/report/delta";
import { ReportToolbar } from "@/components/finance/report/report-toolbar";

const nav = vi.hoisted(() => ({ search: "", push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ push: nav.push }),
}));

afterEach(cleanup);

const toolbar = (search: string) => {
  nav.search = search;
  render(<ReportToolbar today="2026-12-18" />);
};
const hrefOf = (name: string) =>
  screen.getByRole("link", { name }).getAttribute("href");

describe("ReportToolbar", () => {
  it("links to the neighbours and keeps the comparison", () => {
    toolbar("quarter=2026-Q1&compare=yoy");
    expect(screen.getByText("Quý 1/2026")).toBeInTheDocument();
    expect(hrefOf("Kỳ trước")).toBe(
      "/finance/reports?quarter=2025-Q4&compare=yoy",
    );
    expect(hrefOf("Về hiện tại")).toBe(
      "/finance/reports?quarter=2026-Q4&compare=yoy",
    );
  });

  it("switches to the period around the one on screen", () => {
    toolbar("month=2026-05");
    expect(hrefOf("Quý")).toBe("/finance/reports?quarter=2026-Q2");
    expect(hrefOf("Năm")).toBe("/finance/reports?year=2026");
    expect(screen.queryByLabelText("Từ ngày")).toBeNull();
  });

  it("opens custom dates", () => {
    toolbar("from=2026-11-01&to=2026-11-10");
    fireEvent.change(screen.getByLabelText("Đến ngày"), {
      target: { value: "2026-11-20" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Xem" }));
    expect(nav.push).toHaveBeenCalledWith(
      "/finance/reports?from=2026-11-01&to=2026-11-20",
      { scroll: false },
    );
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
