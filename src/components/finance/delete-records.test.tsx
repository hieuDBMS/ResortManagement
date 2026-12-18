import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { IncomesView } from "@/components/finance/incomes-view";
import type { FinanceCatalogs, IncomeRow } from "@/lib/finance/types";

const deleteIncomes = vi.fn();
vi.mock("@/app/(manager)/finance/actions", () => ({
  deleteIncomes: (...args: unknown[]) => deleteIncomes(...args),
}));
vi.mock("@/app/(manager)/finance/scan-action", () => ({}));

const catalogs: FinanceCatalogs = {
  incomeCategories: [{ id: "fb", name: "Nhà hàng" }],
  expenseCategories: [],
  departments: [],
  paymentMethods: [],
  accounts: [],
};
const row = (id: string, description: string) =>
  ({
    id,
    number: `PT-${id}`,
    income_date: "2026-12-17",
    amount: 100_000,
    description,
    category_id: "fb",
    category: "Nhà hàng",
    void_reason: null,
  }) as IncomeRow;
const rows = [row("1", "Lẩu"), row("2", "Cà na"), row("3", "Lẩu cá")];

const show = (canEdit = true) =>
  render(
    <IncomesView
      rows={rows}
      catalogs={catalogs}
      canEdit={canEdit}
      defaultDate="2026-12-18"
    />,
  );
const tick = (label: string) => fireEvent.click(screen.getByLabelText(label));
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  deleteIncomes.mockReset();
  deleteIncomes.mockResolvedValue({ ok: true, message: "Đã xóa." });
});

describe("deleting several records (FR-F12)", () => {
  it("deletes the ticked rows after a confirmation", async () => {
    show();
    tick("Chọn PT-1");
    tick("Chọn PT-2");
    press("Xóa 2 khoản");
    expect(screen.getByRole("dialog")).toHaveTextContent(/200\.000/);
    expect(deleteIncomes).not.toHaveBeenCalled();

    press("Xóa vĩnh viễn");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(deleteIncomes).toHaveBeenCalledWith(["1", "2"]);
    expect(screen.getByText("Đã xóa.")).toBeInTheDocument();
  });

  it("never deletes a ticked row that a search has hidden", () => {
    show();
    tick("Chọn tất cả");
    expect(screen.getByText(/Đã chọn 3 khoản/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Tìm khoản thu"), {
      target: { value: "lẩu" },
    });
    press("Xóa 2 khoản");
    press("Xóa vĩnh viễn");
    expect(deleteIncomes).toHaveBeenCalledWith(["1", "3"]);
  });

  it("keeps the dialog open with the error when deleting fails", async () => {
    deleteIncomes.mockResolvedValue({ message: "Không có quyền." });
    show();
    tick("Chọn PT-1");
    press("Xóa 1 khoản");
    press("Xóa vĩnh viễn");
    expect(await screen.findByText("Không có quyền.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("offers no ticking to people who cannot edit", () => {
    show(false);
    expect(screen.queryByLabelText("Chọn tất cả")).not.toBeInTheDocument();
  });
});
