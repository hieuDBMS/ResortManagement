import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  ExpenseForm,
  type ExpenseDefaults,
} from "@/components/finance/expense-form";
import { ExpensesView } from "@/components/finance/expenses-view";
import type { ExpenseRow, FinanceCatalogs } from "@/lib/finance/types";

const saveExpense = vi.fn();
vi.mock("@/app/(manager)/finance/receipts/actions", () => ({}));
vi.mock("@/app/(manager)/finance/actions", () => ({
  saveExpense: (...args: unknown[]) => saveExpense(...args),
  deleteExpenses: vi.fn(),
}));
vi.mock("@/lib/finance/scan-client", () => ({
  prepareScan: vi.fn(),
  sendScan: vi.fn(),
}));

const catalogs: FinanceCatalogs = {
  hiddenIncomeCategories: [],
  incomeCategories: [],
  expenseCategories: [{ id: "food", name: "Thực phẩm" }],
  departments: [{ id: "fb", name: "Nhà hàng" }],
  paymentMethods: [
    { id: "ck", name: "Chuyển khoản", kind: "bank", default_account_id: "b" },
    { id: "tm", name: "Tiền mặt", kind: "cash", default_account_id: "a" },
  ],
  accounts: [
    { id: "a", name: "Quỹ tiền mặt", kind: "cash" },
    { id: "b", name: "Ngân hàng", kind: "bank" },
  ],
};
const squid = { name: "Mực", quantity: 2, unit: "con", unit_price: 20_000 };
const noodles = { name: "Bún", quantity: 1, unit: "kg", unit_price: 14_000 };
const row: ExpenseRow = {
  id: "e1",
  number: "PC-2612-0001",
  expense_date: "2026-12-17",
  amount: 54_000,
  description: "Đi chợ",
  supplier_name: null,
  items: [squid, noodles],
  status: "draft",
  category_id: "food",
  department_id: "fb",
  account_id: "a",
  payment_method_id: null,
  void_reason: null,
  category: "Thực phẩm",
  department: "Nhà hàng",
  account: "Quỹ tiền mặt",
  created_by_name: null,
};

const show = (defaults: ExpenseDefaults = {}) =>
  render(
    <ExpenseForm catalogs={catalogs} defaults={defaults} onDone={vi.fn()} />,
  );
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));
const total = () => screen.getByText("Tổng tiền").parentElement;
const submit = () =>
  fireEvent.submit(screen.getByLabelText("Nội dung chi").closest("form")!);
async function sent() {
  submit();
  await waitFor(() => expect(saveExpense).toHaveBeenCalled());
  return saveExpense.mock.lastCall![0] as FormData;
}
const saveButton = () =>
  screen.getByRole("button", { name: /^(Tạo khoản chi|Lưu thay đổi)/ });

beforeEach(() => {
  saveExpense.mockReset().mockResolvedValue({ ok: true });
});

describe("typing the items of an expense (FR-E06)", () => {
  it("adds up the prices and sends the items without empty rows", async () => {
    show();
    type("Tên món 1", "Mực");
    type("Số lượng món 1", "1,5");
    type("Đơn vị món 1", "kg");
    type("Đơn giá món 1", "20.000");
    click("Thêm món");
    click("Giảm giá");
    type("Số tiền giảm 2", "5000");
    expect(total()).toHaveTextContent("25.000");

    expect(JSON.parse((await sent()).get("items") as string)).toEqual([
      { name: "Mực", quantity: 1.5, unit: "kg", unit_price: 20_000 },
      { name: "Giảm giá", quantity: 1, unit: "", unit_price: -5_000 },
    ]);
  });

  it("works out the price of one from the line total, with decimals (FR-E07)", async () => {
    show();
    type("Tên món 1", "Chổi");
    type("Thành tiền món 1", "190.000");
    type("Số lượng món 1", "6");
    expect(screen.getByLabelText("Đơn giá món 1")).toHaveValue("31.666,67");
    expect(total()).toHaveTextContent("190.000");
    expect(JSON.parse((await sent()).get("items") as string)).toEqual([
      { name: "Chổi", quantity: 6, unit: "", unit_price: 31_666.666667 },
    ]);
  });

  it("lets the last typed of price and line total decide", () => {
    show();
    type("Số lượng món 1", "6");
    type("Đơn giá món 1", "32000");
    fireEvent.blur(screen.getByLabelText("Đơn giá món 1"));
    const amount = screen.getByLabelText("Thành tiền món 1");
    expect(amount).toHaveValue("192.000");
    type("Thành tiền món 1", "190000");
    expect(screen.getByLabelText("Đơn giá món 1")).toHaveValue("31.666,67");
    type("Đơn giá món 1", "30.000,5");
    expect(screen.getByLabelText("Đơn giá món 1")).toHaveValue("30.000,5");
    expect(amount).toHaveValue("180.003");
    fireEvent.blur(screen.getByLabelText("Đơn giá món 1"));
    type("Thành tiền món 1", "");
    expect(screen.getByLabelText("Đơn giá món 1")).toHaveValue("");
  });

  it("opens a saved price with decimals without changing the total", async () => {
    const broom = {
      name: "Chổi",
      quantity: 6,
      unit: "cây",
      unit_price: 31_666.666667,
    };
    show({ id: "e1", amount: 190_000, items: [broom] });
    expect(total()).toHaveTextContent("190.000");
    expect(JSON.parse((await sent()).get("items") as string)).toEqual([broom]);
  });

  it("sends a half-filled row, so that the check can refuse it", async () => {
    show();
    type("Tên món 1", "Mực");
    type("Số lượng món 1", "abc");
    expect(screen.getByLabelText("Số lượng món 1")).toBeInvalid();
    expect(JSON.parse((await sent()).get("items") as string)).toEqual([
      { name: "Mực", quantity: null, unit: "", unit_price: null },
    ]);
  });

  it("goes through the bill on Enter instead of saving", () => {
    show();
    const enter = (label: string) =>
      fireEvent.keyDown(screen.getByLabelText(label), { key: "Enter" });
    expect(enter("Tên món 1")).toBe(false); // the browser would submit
    expect(screen.queryByLabelText("Tên món 2")).toBeNull();

    type("Tên món 1", "Mực");
    enter("Tên món 1");
    expect(screen.getByLabelText("Số lượng món 1")).toHaveFocus();
    enter("Số lượng món 1");
    expect(screen.getByLabelText("Đơn giá món 1")).toHaveFocus();
    type("Đơn giá món 1", "20000");
    enter("Đơn giá món 1");
    expect(screen.getByLabelText("Tên món 2")).toHaveFocus();

    // Back in a line that has its price: on to the next one, no third.
    enter("Số lượng món 1");
    expect(screen.getByLabelText("Tên món 2")).toHaveFocus();
    expect(screen.queryByLabelText("Tên món 3")).toBeNull();
  });

  it("folds a finished line to one row, and never an unfinished one", () => {
    show({ id: "e1", items: [squid, noodles], amount: 54_000 });
    const lines = () =>
      screen
        .queryAllByRole("button", { name: /^Sửa món/ })
        .map((button) => button.getAttribute("aria-label")!.slice(8));
    expect(lines()).toEqual([
      expect.stringMatching(/^1: Mực, 40\.000/),
      expect.stringMatching(/^2: Bún, 14\.000/),
    ]);

    click(/^Sửa món 1/);
    expect(lines()).toHaveLength(1);
    // Without a price it cannot be folded, whatever else is opened or added.
    type("Đơn giá món 1", "");
    expect(screen.queryByRole("button", { name: "Xong món 1" })).toBeNull();
    click("Thêm món");
    expect(lines()).toEqual([expect.stringMatching(/^2: Bún/)]);
    type("Đơn giá món 1", "25000");
    click("Xong món 1");
    expect(lines()[0]).toMatch(/^1: Mực, 50\.000/);
    expect(screen.getByRole("button", { name: /^Sửa món 1/ })).toHaveFocus();
  });

  it("removes an item, and clears the last one", () => {
    show({ id: "e1", items: [squid, noodles], amount: 54_000 });
    click("Xóa món 1");
    expect(screen.getByLabelText("Tên món 1")).toHaveValue("Bún");
    expect(total()).toHaveTextContent("14.000");
    click("Xóa món 1");
    expect(screen.getByLabelText("Tên món 1")).toHaveValue("");
  });

  it("shows the server's message about the items", async () => {
    saveExpense.mockResolvedValue({
      errors: { items: "Dòng 1: nhập tên món." },
    });
    show();
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("Dòng 1");
  });
});

describe("items that do not add up to the receipt", () => {
  const scanned = { amount: 60_000, items: [squid, noodles] };

  it("cannot be saved before the difference is settled", () => {
    show(scanned);
    expect(screen.getByText(/thiếu 6\.000/)).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
  });

  it("is settled by a line for the difference", async () => {
    show(scanned);
    click("Thêm dòng chênh lệch");
    expect(total()).toHaveTextContent("60.000");
    expect(saveButton()).toBeEnabled();
    expect(JSON.parse((await sent()).get("items") as string)[2]).toEqual({
      name: "Khoản khác",
      quantity: 1,
      unit: "",
      unit_price: 6_000,
    });
  });

  it("takes a discount when the items are above the receipt", () => {
    show({ ...scanned, amount: 50_000 });
    expect(screen.getByText(/dư 4\.000/)).toBeInTheDocument();
    click("Thêm dòng chênh lệch");
    expect(screen.getByLabelText("Số tiền giảm 3")).toHaveValue("4.000");
    expect(total()).toHaveTextContent("50.000");
  });

  it("is settled by fixing a price, or by taking the items' total", () => {
    const { unmount } = show(scanned);
    type("Đơn giá món 2", "20000");
    expect(saveButton()).toBeEnabled();
    unmount();
    show(scanned);
    click("Lấy theo tổng các món");
    expect(saveButton()).toBeEnabled();
    expect(total()).toHaveTextContent("54.000");
  });

  it("keeps the receipt's amount when switching to a total only", async () => {
    show(scanned);
    click(/Chỉ ghi tổng tiền/);
    expect(screen.getByLabelText("Số tiền")).toHaveValue("60.000");
    const data = await sent();
    expect(data.get("amount")).toBe("60000");
    expect(data.has("items")).toBe(false);
  });
});

describe("an expense with only a total", () => {
  it("opens as before and can get items later", () => {
    show({ id: "e1", amount: 40_000, items: [] });
    expect(screen.getByLabelText("Số tiền")).toHaveValue("40.000");
    click("Ghi chi tiết giá từng món");
    expect(saveButton()).toBeDisabled();
    type("Tên món 1", "Mực");
    type("Đơn giá món 1", "40000");
    expect(saveButton()).toBeEnabled();
  });
});

it("lets the prices of a saved expense change its total", () => {
  show({ id: "e1", amount: 54_000, items: [squid, noodles] });
  type("Đơn giá món 1", "30000");
  expect(total()).toHaveTextContent("74.000");
  expect(saveButton()).toBeEnabled();
});

describe("payment method of a new expense (FR-F18)", () => {
  const method = () => screen.getByLabelText(/^Phương thức/);
  const fund = () => screen.getByLabelText("Chi từ quỹ");

  it("starts as cash, and the fund follows a change", async () => {
    render(
      <ExpensesView
        rows={[]}
        catalogs={catalogs}
        canEdit
        defaultDate="2026-12-18"
        today="2026-12-18"
      />,
    );
    click("Tạo khoản chi");
    await screen.findByLabelText("Tên món 1");
    expect(method()).toHaveValue("tm");
    expect(fund()).toHaveValue("a");
    fireEvent.change(method(), { target: { value: "ck" } });
    expect(fund()).toHaveValue("b");
  });

  it("leaves a saved expense without a method as it is", () => {
    show({ id: "e1", amount: 5, items: [], status: "paid", account_id: "b" });
    expect(method()).toHaveValue("");
    expect(fund()).toHaveValue("b");
  });
});

describe("reading the prices", () => {
  const view = (rows: ExpenseRow[]) =>
    render(
      <ExpensesView
        rows={rows}
        catalogs={catalogs}
        canEdit={false}
        defaultDate="2026-12-18"
        today="2026-12-18"
      />,
    );

  it("opens and closes the price list under a row", () => {
    view([row, { ...row, id: "e2", number: "PC-2612-0002", items: [] }]);
    const toggle = screen.getByRole("button", { name: /^Giá 2 món/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    const table = screen.getByRole("table", { name: "Giá các món" });
    const cells = within(within(table).getAllByRole("row")[1])
      .getAllByRole("cell")
      .map((cell) => cell.textContent!.replace(/\s/g, " "));
    // The first cell also says it for a phone, which has no room for the columns.
    expect(cells).toEqual([
      "Mực2 con × 20.000 ₫",
      "2 con",
      "20.000 ₫",
      "40.000 ₫",
    ]);
    expect(within(table).getAllByRole("row").at(-1)).toHaveTextContent(
      "54.000",
    );
    fireEvent.click(toggle);
    expect(screen.queryByRole("table", { name: "Giá các món" })).toBeNull();
  });

  it("finds an expense by the name of an item", () => {
    view([row, { ...row, id: "e2", number: "PC-2612-0002", items: [] }]);
    type("Tìm khoản chi", "mực");
    expect(screen.getByText("PC-2612-0001")).toBeInTheDocument();
    expect(screen.queryByText("PC-2612-0002")).toBeNull();
  });

  it("has no approval step, also for a large unpaid expense (FR-E04 removed)", async () => {
    render(
      <ExpensesView
        rows={[{ ...row, amount: 8_000_000, items: [] }]}
        catalogs={catalogs}
        canEdit
        defaultDate="2026-12-18"
        today="2026-12-18"
      />,
    );
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Tất cả (1)",
      "Chưa chi (1)",
      "Đã chi (0)",
    ]);
    click("Tạo khoản chi");
    await screen.findByLabelText("Tên món 1");
    type("Tên món 1", "Máy phát điện");
    type("Đơn giá món 1", "8000000");
    const status = screen.getByLabelText("Trạng thái");
    expect(
      within(status)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Chưa chi", "Đã chi"]);
    expect(document.body).not.toHaveTextContent(/duyệt/i);
  });
});
