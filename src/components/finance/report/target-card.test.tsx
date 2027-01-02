import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import {
  TargetCard,
  TargetPart,
} from "@/components/finance/report/target-card";
import type { RevenueTarget } from "@/lib/finance/target";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const target = (
  income: number,
  more: Partial<RevenueTarget> = {},
): RevenueTarget => ({
  whole: {
    name: "Tháng 12/2026",
    income,
    spent: 30_000_000,
    pay: 50_000_000,
    payOf: "Lương cả tháng của 8 người",
  },
  passed: null,
  since: null,
  ahead: null,
  part: null,
  months: [],
  days: [],
  pay: [],
  notes: ["Lương tháng 12/2026 đã chốt công."],
  ...more,
});
/** The amount under a name. */
const figure = (name: string) =>
  screen.getByText(name).nextSibling?.textContent?.replace(/\u00a0/g, " ");

it("says in words whether what is left after the expenses is enough for the pay (FR-D17)", () => {
  const { rerender } = render(<TargetCard target={target(60_000_000)} />);
  expect(screen.getByText("Chưa đủ trả lương")).toBeInTheDocument();
  expect(screen.getByText(/^Thiếu 20\.000\.000/)).toBeInTheDocument();
  expect(["Đã có 60%", "Cần có"].map(figure)).toEqual([
    "30.000.000 ₫",
    "50.000.000 ₫",
  ]);
  expect(screen.getByText("Lương cả tháng của 8 người")).toBeInTheDocument();
  expect(screen.getByText(/đã chốt công/)).toBeInTheDocument();

  // More than enough has no percentage: 120% would only raise a question.
  rerender(<TargetCard target={target(90_000_000, { since: "2026-12-20" })} />);
  expect(screen.getByText("Đã đủ trả lương")).toBeInTheDocument();
  expect(screen.getByText(/^Dư 10\.000\.000/)).toBeInTheDocument();
  expect(screen.getByText("Đủ từ ngày 20/12.")).toBeInTheDocument();
  expect(figure("Đã có")).toBe("60.000.000 ₫");
  expect(screen.queryByText(/%/)).toBeNull();

  rerender(<TargetCard target={target(20_000_000)} />);
  expect(figure("Đang lỗ")).toBe("10.000.000 ₫");
});

it("says while the month runs what every day that is left has to bring", () => {
  const running = { passed: "đã qua 21 trên 31 ngày" };
  const { rerender } = render(
    <TargetCard
      target={target(60_000_000, {
        ...running,
        ahead: { days: 10, each: 2_000_000 },
      })}
    />,
  );
  expect(screen.getByText(/đã qua 21 trên 31 ngày/)).toBeInTheDocument();
  expect(screen.getByText(/^Còn thiếu 20\.000\.000/)).toBeInTheDocument();
  expect(figure("10 ngày còn lại, mỗi ngày cần")).toBe("2.000.000 ₫");
  rerender(
    <TargetCard
      target={target(60_000_000, {
        ...running,
        ahead: { days: 1, each: 20_000_000 },
      })}
    />,
  );
  expect(figure("Ngày cuối tháng cần")).toBe("20.000.000 ₫");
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
