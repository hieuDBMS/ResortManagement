import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { IncomeForm } from "@/components/finance/income-form";
import type { FinanceCatalogs } from "@/lib/finance/types";

const saveIncome = vi.fn();
vi.mock("@/app/(manager)/finance/actions", () => ({
  saveIncome: (...args: unknown[]) => saveIncome(...args),
}));

const catalogs: FinanceCatalogs = {
  incomeCategories: [
    { id: "room", name: "Tiền phòng" },
    { id: "fb", name: "Nhà hàng" },
  ],
  expenseCategories: [],
  departments: [],
  paymentMethods: [
    { id: "bank", name: "Chuyển khoản", kind: "bank", default_account_id: "a" },
  ],
  accounts: [{ id: "a", name: "Tài khoản ngân hàng", kind: "bank" }],
};
const shared = {
  income_date: "2026-12-17",
  payment_method_id: "bank",
  account_id: "a",
};
const scanned = {
  ...shared,
  amount: 2_300_000,
  parts: [
    { category_id: "room", amount: 1_625_000, description: "Thêm giờ" },
    { category_id: "fb", amount: 675_000, description: "Cà na, bưởi" },
  ],
};
const sent = () => saveIncome.mock.calls[0][0] as FormData;

beforeEach(() => {
  saveIncome.mockReset();
  saveIncome.mockResolvedValue({ ok: true, message: "ok" });
});

describe("IncomeForm with several income sources (FR-F09)", () => {
  it("shows the scanned split and submits it in one save", async () => {
    const onDone = vi.fn();
    render(
      <IncomeForm catalogs={catalogs} defaults={scanned} onDone={onDone} />,
    );
    expect(screen.getByLabelText("Nguồn thu khoản 1")).toHaveValue("room");
    expect(screen.getByLabelText("Số tiền khoản 2")).toHaveValue("675.000");
    expect(screen.queryByText(/Lệch/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Ghi 2 khoản thu" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(saveIncome).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(sent().get("parts")))).toEqual(scanned.parts);
    expect(sent().get("income_date")).toBe("2026-12-17");
  });

  it("points out a difference from the receipt total", () => {
    render(
      <IncomeForm catalogs={catalogs} defaults={scanned} onDone={vi.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("Số tiền khoản 2"), {
      target: { value: "600000" },
    });
    expect(screen.getByRole("status")).toHaveTextContent(/Lệch 75\.000/);
  });

  it("splits by hand, keeping what was typed, and merges back", () => {
    render(
      <IncomeForm
        catalogs={catalogs}
        defaults={{ ...shared, category_id: "room" }}
        onDone={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText("Số tiền"), {
      target: { value: "2300000" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Tách nhiều nguồn thu" }),
    );
    expect(screen.getByLabelText("Số tiền khoản 1")).toHaveValue("2.300.000");
    expect(screen.getByLabelText("Nguồn thu khoản 2")).toHaveValue("");

    fireEvent.click(
      screen.getByRole("button", { name: "Gộp thành một khoản" }),
    );
    expect(screen.getByLabelText("Số tiền")).toHaveValue("2.300.000");
    expect(screen.getByLabelText("Nguồn thu")).toHaveValue("room");
  });

  it("does not offer a split for a saved income", () => {
    render(
      <IncomeForm
        catalogs={catalogs}
        defaults={{ ...shared, id: "x", amount: 5 }}
        onDone={vi.fn()}
      />,
    );
    expect(
      screen.queryByRole("button", { name: "Tách nhiều nguồn thu" }),
    ).not.toBeInTheDocument();
  });
});
