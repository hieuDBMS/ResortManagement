import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import {
  TargetCard,
  TargetPart,
} from "@/components/finance/report/target-card";
import type { RevenueTarget } from "@/lib/finance/target";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const target = (income: number): RevenueTarget => ({
  rows: [{ name: "Tháng 12/2026", income, spent: 30_000_000, pay: 50_000_000 }],
  months: [],
  days: [],
  pay: [],
  notes: ["Doanh thu cần đạt là 80.000.000 ₫."],
});
/** The amount under a name. */
const figure = (name: string) =>
  screen.getByText(name).nextSibling?.textContent?.replace(/\u00a0/g, " ");

it("says in words whether what is left after the expenses is enough for the pay (FR-D17)", () => {
  const { rerender } = render(<TargetCard target={target(60_000_000)} />);
  expect(screen.getByText("Chưa đủ trả lương")).toBeInTheDocument();
  expect(screen.getByText("60%")).toBeInTheDocument();
  expect(screen.getByText(/Thiếu 20\.000\.000/)).toBeInTheDocument();
  expect(["Đã thu", "Đã chi", "Còn lại", "Lương phải trả"].map(figure)).toEqual(
    ["60.000.000 ₫", "30.000.000 ₫", "30.000.000 ₫", "50.000.000 ₫"],
  );
  expect(screen.getByText(/cần đạt là 80/)).toBeInTheDocument();

  rerender(<TargetCard target={target(90_000_000)} />);
  expect(screen.getByText("Đã đủ trả lương")).toBeInTheDocument();
  expect(screen.getByText("120%")).toBeInTheDocument();
  expect(screen.getByText(/Vượt 10\.000\.000/)).toBeInTheDocument();

  rerender(<TargetCard target={target(20_000_000)} />);
  expect(screen.getByText("0%")).toBeInTheDocument();
  expect(figure("Còn lại")).toBe("Lỗ 10.000.000 ₫");
});

it("says why there is no target, and when the pay could not be read", async () => {
  const { rerender } = render(<TargetCard target={null} />);
  expect(screen.getByText(/Chưa có chấm công/)).toBeInTheDocument();
  rerender(
    await TargetPart({
      target: Promise.resolve({ data: null, error: "Máy chủ quá chậm" }),
    }),
  );
  expect(screen.getByRole("alert")).toHaveTextContent("Máy chủ quá chậm");
});
