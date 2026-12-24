import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { SoldCard, type SoldView } from "@/components/finance/report/sold-card";
import type { SoldItem } from "@/lib/finance/analysis";

afterEach(cleanup);

const item = (
  name: string,
  quantity: number,
  amount: number,
  more: Partial<SoldItem> = {},
): SoldItem => ({
  name,
  unit: "",
  quantity,
  amount,
  count: 1,
  before: null,
  ...more,
});

const hotpot = item("Lẩu cá lăng", 5, 2_750_000, {
  before: { quantity: 4, amount: 2_200_000 },
});
const water = item("Nước suối", 42, 620_000, {
  before: { quantity: 42, amount: 630_000 },
});
const tea = item("Trà đá", 60, 0, { before: { quantity: 30, amount: 0 } });

const RESTAURANT: SoldView = {
  source: "Nhà hàng",
  most: [hotpot, water],
  often: [tea, water, hotpot],
  discount: { amount: 250_000, count: 3 },
  income: 5_000_000,
  listed: 3_120_000,
};
const SHRIMP: SoldView = {
  source: "Bán tôm",
  most: [item("Tôm sú", 40, 7_200_000, { unit: "kg" })],
  often: [item("Tôm sú", 40, 7_200_000, { unit: "kg" })],
  discount: { amount: 0, count: 0 },
  income: 7_200_000,
  listed: 7_200_000,
};

const lines = () =>
  within(screen.getByRole("tabpanel"))
    .getAllByRole("listitem")
    .map((line) => line.textContent!.replaceAll("\u00a0", " "));

describe("SoldCard (FR-F25)", () => {
  it("shows what brought in most, with quantity and price", () => {
    render(<SoldCard sources={[RESTAURANT]} compared="tháng 11/2026" />);
    expect(lines()).toEqual([
      "Lẩu cá lăng2.750.000 ₫5 × 550.000 ₫+25%",
      // Not always sold at one price: an average.
      "Nước suối620.000 ₫42 · TB 14.762 ₫−1,6%",
    ]);
    expect(
      screen.getByText(/Nhà hàng: 3,1 tr trong 5 tr có ghi từng món/),
    ).toHaveTextContent("Đã giảm giá 250 k, 3 lần.");
    // One source: nothing to choose from.
    expect(screen.queryByRole("group")).toBeNull();
  });

  it("shows what is sold most often, free dishes too", () => {
    render(<SoldCard sources={[RESTAURANT]} compared="tháng 11/2026" />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Bán nhiều" }), {
      button: 0,
    });
    expect(lines()[0]).toBe("Trà đá60Miễn phí+100%");
  });

  it("shows one source at a time", () => {
    render(
      <SoldCard sources={[RESTAURANT, SHRIMP]} compared="tháng 11/2026" />,
    );
    const shrimp = screen.getByRole("button", { name: "Bán tôm" });
    expect(shrimp).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(shrimp);
    expect(shrimp).toHaveAttribute("aria-pressed", "true");
    expect(lines()).toEqual(["Tôm sú7.200.000 ₫40 kg × 180.000 ₫"]);
    expect(
      screen.getByText(/Bán tôm: mọi khoản thu đều ghi từng món/),
    ).toHaveTextContent("Chưa so từng món với tháng 11/2026");
  });

  it("says how to begin when no income lists its items", () => {
    render(<SoldCard sources={[]} compared={null} />);
    expect(screen.getByText(/nhập từng món và đơn giá/)).toBeInTheDocument();
  });
});
