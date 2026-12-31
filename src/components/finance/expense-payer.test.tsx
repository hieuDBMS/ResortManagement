import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { InBook } from "@/components/finance/book";
import {
  ExpenseForm,
  type ExpenseDefaults,
} from "@/components/finance/expense-form";
import { ExpensesView } from "@/components/finance/expenses-view";
import type { FinanceBook } from "@/lib/finance/books";
import type { ExpenseRow, FinanceCatalogs } from "@/lib/finance/types";

/** Where the money of an expense comes from: a fund, or the boss (FR-F30). */

const moveExpenses = vi.fn();
vi.mock("@/app/(manager)/finance/receipts/actions", () => ({}));
vi.mock("@/app/(manager)/finance/actions", () => ({
  moveExpenses: (...args: unknown[]) => moveExpenses(...args),
  saveExpense: vi.fn(),
  deleteExpenses: vi.fn(),
}));

const catalogs: FinanceCatalogs = {
  hiddenIncomeCategories: [],
  incomeCategories: [],
  expenseCategories: [{ id: "farm", name: "Trồng trọt" }],
  departments: [
    { id: "a", name: "Nhà hàng" },
    { id: "b", name: "Buồng phòng" },
  ],
  paymentMethods: [
    { id: "cash", name: "Tiền mặt", kind: "cash", default_account_id: "fund" },
    { id: "ck", name: "Chuyển khoản", kind: "bank", default_account_id: "vcb" },
  ],
  accounts: [
    { id: "fund", name: "Quỹ tiền mặt", kind: "cash" },
    { id: "vcb", name: "Vietcombank", kind: "bank" },
    { id: "owed", name: "Sếp trả cuối tháng", kind: "clearing" },
    { id: "settled", name: "Sếp đã trả", kind: "clearing" },
  ],
};
const CASH = { payment_method_id: "cash", account_id: "fund" };

describe("the fund of an expense", () => {
  const show = (
    defaults: ExpenseDefaults,
    book: FinanceBook = "resort",
    using = catalogs,
  ) =>
    render(
      <InBook book={book}>
        <ExpenseForm
          catalogs={using}
          defaults={{ status: "paid", ...CASH, ...defaults }}
          onDone={() => {}}
        />
      </InBook>,
    );
  const choose = (label: RegExp, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const fund = () => screen.getByLabelText(/^(Chi từ quỹ|Ai trả)/);

  it("is one of the resort's for every department of it, rooms or restaurant", () => {
    show({});
    choose(/^Bộ phận/, "a");
    expect(fund()).toHaveDisplayValue("Quỹ tiền mặt");
    choose(/^Bộ phận/, "b");
    expect(fund()).toHaveDisplayValue("Quỹ tiền mặt");
    choose(/^Phương thức/, "ck");
    expect(fund()).toHaveDisplayValue("Vietcombank");
  });

  it("is the boss in an area of the farm, however it was paid", () => {
    show({}, "poultry");
    expect(fund()).toHaveDisplayValue("Sếp trả cuối tháng");
    choose(/^Bộ phận/, "a");
    choose(/^Phương thức/, "ck");
    expect(fund()).toHaveDisplayValue("Sếp trả cuối tháng");
  });

  it("says that the bank pays when the cash is short (FR-F31)", () => {
    show({});
    const hint = screen.getByText(/tự tính vào chuyển khoản/);
    expect(hint).not.toHaveClass("invisible");
    choose(/^Phương thức/, "ck");
    expect(hint).toHaveClass("invisible");
  });

  it("keeps what a record or an unsaved form has", () => {
    const { unmount } = show({ id: "e1" }, "garden");
    expect(fund()).toHaveDisplayValue("Quỹ tiền mặt");
    unmount();
    show({ request_id: "r1" }, "garden");
    expect(fund()).toHaveDisplayValue("Quỹ tiền mặt");
  });

  it("offers 'Sếp đã trả' only to an expense that has it", () => {
    const { unmount } = show({});
    expect(screen.queryByRole("option", { name: "Sếp đã trả" })).toBeNull();
    unmount();
    show({ id: "e1", account_id: "settled" }, "garden");
    expect(fund()).toHaveDisplayValue("Sếp đã trả");
  });

  it("stays as it was while there is nothing for the boss yet", () => {
    show({}, "garden", {
      ...catalogs,
      accounts: catalogs.accounts.slice(0, 2),
    });
    expect(fund()).toHaveDisplayValue("Quỹ tiền mặt");
  });
});

describe("changing the fund of several expenses", () => {
  const row = (id: string, department: string, amount: number) =>
    ({
      id,
      number: `PC-${id}`,
      expense_date: "2026-12-08",
      amount,
      description: `Chi ${id}`,
      items: [],
      department_id: department,
      department,
      category_id: "farm",
      category: "Trồng trọt",
      status: "paid",
      ...CASH,
      account: "Quỹ tiền mặt",
      void_reason: null,
      supplier_name: null,
    }) as unknown as ExpenseRow;
  const show = (rows: ExpenseRow[], book: FinanceBook = "resort") =>
    render(
      <InBook book={book}>
        <ExpensesView
          rows={rows}
          catalogs={catalogs}
          canEdit
          defaultDate="2026-12-29"
          today="2026-12-29"
        />
      </InBook>,
    );
  it("names the fund that really paid (FR-F31)", () => {
    show([
      { ...row("a", "Nhà hàng", 600), paid_by: "Vietcombank" },
      row("b", "Nhà hàng", 100),
    ]);
    expect(screen.getAllByText(/Vietcombank/)).toHaveLength(1);
    expect(screen.getByText("(thay tiền mặt)")).toBeInTheDocument();
    expect(screen.getAllByText("Quỹ tiền mặt")).toHaveLength(1);
  });

  const chooseAll = (change = "Đổi quỹ") => {
    fireEvent.click(screen.getAllByRole("checkbox", { name: /tất cả/i })[0]);
    fireEvent.click(screen.getByRole("button", { name: change }));
  };
  const text = () =>
    screen.getByRole("dialog").textContent!.replace(/\s/g, " ");
  const move = (count: number) =>
    screen.findByRole("button", { name: `Chuyển ${count} khoản` });

  beforeEach(() => {
    moveExpenses.mockReset().mockResolvedValue({
      ok: true,
      message: "Đã chuyển 3 khoản chi.",
    });
  });

  it("shows every department with its amount, for the boss by itself", async () => {
    show(
      [
        row("1", "Nuôi gà", 100_000),
        row("2", "Nuôi vịt", 500_000),
        row("3", "Nuôi gà", 200_000),
      ],
      "poultry",
    );
    chooseAll("Đổi người trả");
    expect(screen.getByLabelText("Chuyển sang")).toHaveDisplayValue(
      "Sếp trả cuối tháng",
    );
    expect(text()).toMatch(
      /Nuôi vịt 1 khoản500\.000 ₫Nuôi gà 2 khoản300\.000 ₫Tổng 3 khoản800\.000 ₫/,
    );
    fireEvent.click(await move(3));
    expect(await screen.findByText("Đã chuyển 3 khoản chi.")).toBeVisible();
    const [ids, payer] = moveExpenses.mock.calls[0];
    expect([...ids].sort()).toEqual(["1", "2", "3"]);
    expect(payer).toBe("owed");
    expect(screen.queryByRole("button", { name: /^Đổi/ })).toBeNull();
  });

  it("asks for the fund in the resort", async () => {
    show([row("1", "Nhà hàng", 100_000), row("2", "Buồng phòng", 500_000)]);
    chooseAll();
    expect(await move(2)).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Chuyển sang"), {
      target: { value: "vcb" },
    });
    moveExpenses.mockRejectedValueOnce(new Error("đứt"));
    fireEvent.click(await move(2));
    expect(
      await screen.findByText(/Mất kết nối khi đang chuyển/),
    ).toBeVisible();
    fireEvent.click(await move(2));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(moveExpenses.mock.calls[1][1]).toBe("vcb");
  });
});
