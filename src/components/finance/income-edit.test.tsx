import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { IncomesView } from "@/components/finance/incomes-view";
import type { FinanceCatalogs, IncomeRow } from "@/lib/finance/types";

const saveIncome = vi.fn();
vi.mock("@/app/(manager)/finance/receipts/actions", () => ({}));
vi.mock("@/app/(manager)/finance/actions", () => ({
  saveIncome: (...args: unknown[]) => saveIncome(...args),
  deleteIncomes: vi.fn(),
}));

const catalogs: FinanceCatalogs = {
  hiddenIncomeCategories: [],
  incomeCategories: [
    { id: "room", name: "Tiền phòng" },
    { id: "fb", name: "Nhà hàng" },
  ],
  expenseCategories: [],
  departments: [],
  paymentMethods: [
    { id: "cash", name: "Tiền mặt", kind: "cash", default_account_id: "fund" },
    { id: "ck", name: "Chuyển khoản", kind: "bank", default_account_id: "vcb" },
  ],
  accounts: [
    { id: "fund", name: "Quỹ tiền mặt", kind: "cash" },
    { id: "vcb", name: "Vietcombank", kind: "bank" },
  ],
};
const VERSION = "2026-12-17T03:04:05.123456+00:00";
const row: IncomeRow = {
  id: "i1",
  number: "PT-2612-0001",
  income_date: "2026-12-17",
  amount: 1_000_000,
  description: "Phòng 101",
  items: [],
  category_id: "room",
  category: "Tiền phòng",
  payment_method_id: "cash",
  payment_method: "Tiền mặt",
  account_id: "fund",
  account: "Quỹ tiền mặt",
  void_reason: null,
  updated_at: VERSION,
};

const show = (rows = [row], canEdit = true) =>
  render(
    <IncomesView
      rows={rows}
      catalogs={catalogs}
      dishes={[]}
      canEdit={canEdit}
      defaultDate="2026-12-18"
      today="2026-12-18"
    />,
  );
async function open(one = row) {
  fireEvent.click(
    screen.getByRole("button", {
      name: `Sửa ${one.number}: ${one.description}`,
    }),
  );
  await screen.findByLabelText("Số tiền");
}
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const save = () => screen.getByRole("button", { name: /^Lưu thay đổi/ });

beforeEach(() => {
  saveIncome.mockReset();
  saveIncome.mockResolvedValue({ ok: true, id: "i1", message: "ok" });
});
afterEach(() => vi.restoreAllMocks());

describe("editing an income (FR-F06)", () => {
  it("opens from the description too, filled with what is saved", async () => {
    show();
    press("Sửa PT-2612-0001: Phòng 101");
    expect(await screen.findByLabelText("Số tiền")).toHaveValue("1.000.000");
    expect(screen.getByRole("dialog")).toHaveAccessibleName(
      "Sửa khoản thu nhà hàng PT-2612-0001",
    );
    expect(screen.getByLabelText("Ngày thu")).toHaveValue("2026-12-17");
    expect(screen.getByLabelText("Nguồn thu")).toHaveValue("room");
    expect(screen.getByLabelText("Phương thức")).toHaveValue("cash");
    expect(screen.getByLabelText("Vào quỹ")).toHaveValue("fund");
    expect(screen.getByLabelText("Diễn giải")).toHaveValue("Phòng 101");
  });

  it("can be saved only when something changed, and undone", async () => {
    show();
    await open();
    expect(save()).toBeDisabled();
    type("Số tiền", "1200000");
    type("Phương thức", "ck");
    expect(
      screen.getByText("Đã đổi: Số tiền, Phương thức, Vào quỹ"),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Trước: 1\.000\.000/)).toBeInTheDocument();
    expect(screen.getByText("Trước: Quỹ tiền mặt")).toBeInTheDocument();
    expect(save()).toBeEnabled();

    press("Hoàn tác");
    expect(screen.getByLabelText("Số tiền")).toHaveValue("1.000.000");
    expect(screen.getByLabelText("Vào quỹ")).toHaveValue("fund");
    expect(save()).toBeDisabled();
  });

  it("sends the version on screen and marks the row afterwards", async () => {
    show();
    await open();
    type("Số tiền", "1200000");
    type("Ngày thu", "2026-11-30");
    fireEvent.click(save());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    const sent = Object.fromEntries(saveIncome.mock.calls[0][0] as FormData);
    expect(sent).toMatchObject({
      id: "i1",
      updated_at: VERSION,
      amount: "1200000",
      income_date: "2026-11-30",
      category_id: "room",
      description: "Phòng 101",
    });
    expect(sent).not.toHaveProperty("parts");
    expect(
      screen.getByText(
        "Đã lưu thay đổi của PT-2612-0001. Khoản này đã chuyển sang tháng 11/2026.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Vừa sửa")).toBeInTheDocument();
  });

  it("asks before throwing changes away, and only then", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    show();
    await open();
    type("Diễn giải", "Phòng 102");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(confirm).toHaveBeenCalledOnce();
    expect(screen.getByLabelText("Diễn giải")).toHaveValue("Phòng 102");

    press("Hoàn tác");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(confirm).toHaveBeenCalledOnce();
    expect(saveIncome).not.toHaveBeenCalled();
  });

  it("stays open with what was typed when saving fails", async () => {
    saveIncome.mockResolvedValue({ message: "Khoản này vừa được sửa." });
    show();
    await open();
    type("Số tiền", "5");
    fireEvent.click(save());
    expect(await screen.findByRole("alert")).toHaveTextContent("vừa được sửa");
    expect(screen.getByLabelText("Số tiền")).toHaveValue("5");
    await waitFor(() => expect(save()).toBeEnabled());
  });

  it("keeps a source, method and fund that are no longer in use", async () => {
    const old = {
      ...row,
      category_id: "spa",
      category: "Spa",
      payment_method_id: "momo",
      payment_method: "MoMo",
      account_id: "vi",
      account: "Ví MoMo",
    };
    show([old]);
    await open();
    expect(screen.getByLabelText("Nguồn thu")).toHaveDisplayValue(
      "Spa (ngừng dùng)",
    );
    expect(screen.getByLabelText("Vào quỹ")).toHaveDisplayValue(
      "Ví MoMo (ngừng dùng)",
    );
    type("Số tiền", "7");
    fireEvent.click(save());
    await waitFor(() => expect(saveIncome).toHaveBeenCalled());
    expect(
      Object.fromEntries(saveIncome.mock.calls[0][0] as FormData),
    ).toMatchObject({
      category_id: "spa",
      payment_method_id: "momo",
      account_id: "vi",
    });
  });

  it("offers no edit to readers or for a cancelled income", () => {
    const { unmount } = show([row], false);
    expect(screen.queryByRole("button", { name: /^Sửa/ })).toBeNull();
    unmount();
    show([{ ...row, void_reason: "Thu nhầm" }]);
    fireEvent.click(screen.getByLabelText(/khoản đã hủy/));
    expect(screen.getByText("Phòng 101")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Sửa/ })).toBeNull();
  });
});
