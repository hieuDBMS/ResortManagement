import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InBook } from "@/components/finance/book";
import { ExpensesView } from "@/components/finance/expenses-view";
import { IncomesView } from "@/components/finance/incomes-view";
import type { FinanceBook } from "@/lib/finance/books";
import type {
  ExpenseRow,
  FinanceCatalogs,
  IncomeRow,
} from "@/lib/finance/types";
import { idleAtOnce } from "@/test/idle";

vi.mock("@/app/(manager)/finance/receipts/actions", () => ({}));
vi.mock("@/app/(manager)/finance/actions", () => ({ saveExpense: vi.fn() }));
vi.mock("@/lib/finance/scan-client", () => ({}));
let params = new URLSearchParams();
vi.mock("next/navigation", () => ({
  usePathname: () => "/finance/income",
  useSearchParams: () => params,
}));
afterEach(() => {
  params = new URLSearchParams();
});

const catalogs: FinanceCatalogs = {
  hiddenIncomeCategories: [],
  incomeCategories: [
    { id: "room", name: "Tiền phòng" },
    { id: "fb", name: "Nhà hàng" },
  ],
  expenseCategories: [],
  departments: [],
  paymentMethods: [],
  accounts: [],
};
const income = (
  id: string,
  income_date: string,
  amount: number,
  category_id = "room",
) =>
  ({
    id,
    number: `PT-${id}`,
    income_date,
    amount,
    description: `Khoản ${id}`,
    category_id,
    category: category_id === "room" ? "Tiền phòng" : "Nhà hàng",
    payment_method_id: "cash",
    payment_method: "Tiền mặt",
    account: "Quỹ tiền mặt",
    void_reason: null,
    items: [],
  }) as unknown as IncomeRow;

const incomes = [
  income("1", "2026-12-22", 100_000),
  income("2", "2026-12-22", 250_000, "fb"),
  income("3", "2026-12-21", 300_000),
  income("4", "2026-12-19", 400_000),
  income("5", "2026-12-19", 500_000, "fb"),
];
const showIncomes = (rows = incomes, book: FinanceBook = "resort") =>
  render(
    <InBook book={book}>
      <IncomesView
        rows={rows}
        catalogs={catalogs}
        dishes={[]}
        canEdit
        defaultDate="2026-12-22"
        today="2026-12-22"
      />
    </InBook>,
  );
/** The heading of a day, with its total. */
const day = (name: RegExp) =>
  screen.getByRole("button", { name }).closest("tr") as HTMLElement;
const click = (name: RegExp | string) =>
  fireEvent.click(screen.getByRole("button", { name }));

describe("a list with one heading per day (FR-F23)", () => {
  it("adds up every day, and starts with the latest two unfolded", () => {
    showIncomes();
    expect(day(/^Hôm nay, 22\/12/)).toHaveTextContent(/2 khoản.*350\.000/);
    expect(day(/^Hôm qua, 21\/12/)).toHaveTextContent(/300\.000/);
    expect(day(/^Thứ Bảy, 19\/12/)).toHaveTextContent(/2 khoản.*900\.000/);
    expect(screen.getByText("Khoản 3")).toBeInTheDocument();
    expect(screen.queryByText("Khoản 4")).not.toBeInTheDocument();
  });

  it("names the fund of an income, but no account of the fish (FR-F29)", () => {
    const { unmount } = showIncomes();
    expect(screen.getAllByText("Quỹ tiền mặt").length).toBeGreaterThan(0);
    unmount();
    showIncomes(incomes, "fish");
    expect(screen.getAllByText("Tiền mặt").length).toBeGreaterThan(0);
    expect(screen.queryByText("Quỹ tiền mặt")).toBeNull();
  });

  it("unfolds a day with one tap, and all of them at once", () => {
    showIncomes();
    click(/^Thứ Bảy, 19\/12/);
    expect(screen.getByText("Khoản 4")).toBeInTheDocument();
    click(/^Hôm nay/);
    expect(screen.queryByText("Khoản 1")).not.toBeInTheDocument();
    click("Mở mọi ngày");
    expect(screen.getAllByText(/^Khoản \d$/)).toHaveLength(5);
    click("Thu gọn các ngày");
    expect(screen.queryByText(/^Khoản \d$/)).not.toBeInTheDocument();
  });

  it("opens the days that a search finds, also without accents", () => {
    showIncomes();
    fireEvent.change(screen.getByLabelText("Tìm khoản thu"), {
      target: { value: "khoan 5" },
    });
    expect(screen.getByText("Khoản 5")).toBeInTheDocument();
    expect(screen.getByText("Thứ Bảy, 19/12")).toBeInTheDocument();
    expect(screen.queryByText(/^Hôm nay/)).not.toBeInTheDocument();
  });

  it("opens a day in full, however many rows are drawn already (NFR-08)", () => {
    idleAtOnce();
    showIncomes([
      ...Array.from({ length: 48 }, (_, i) =>
        income(`a${i}`, "2026-12-22", 1000),
      ),
      ...Array.from({ length: 30 }, (_, i) =>
        income(`b${i}`, "2026-12-19", 1000),
      ),
      ...Array.from({ length: 30 }, (_, i) =>
        income(`c${i}`, "2026-12-18", 1000),
      ),
    ]);
    // The two latest days hold 78 rows: 50 are drawn.
    expect(screen.getAllByLabelText(/^Chọn PT-/)).toHaveLength(50);
    click("Hiện tất cả");
    click(/^Thứ Sáu, 18\/12/);
    expect(screen.getAllByLabelText(/^Chọn PT-/)).toHaveLength(108);
  });

  it("shows only one source, with the days added up again (FR-F06)", () => {
    showIncomes();
    const sources = screen.getByRole("group", { name: "Lọc theo nguồn thu" });
    const chip = (name: RegExp) =>
      within(sources).getByRole("button", { name });
    expect(sources).toHaveTextContent(/Tiền phòng 800 k.*Nhà hàng 750 k/);
    const everything = day(/^Hôm nay/).textContent;
    fireEvent.click(chip(/Nhà hàng/));
    expect(chip(/Nhà hàng/)).toHaveAttribute("aria-pressed", "true");
    expect(chip(/Mọi nguồn thu/)).toHaveAttribute("aria-pressed", "false");
    expect(day(/^Hôm nay/)).toHaveTextContent(/1 khoản.*250\.000/);
    expect(day(/^Thứ Bảy/)).toHaveTextContent(/1 khoản.*500\.000/);
    expect(screen.getByText(/^Tổng 750\.000/)).toBeInTheDocument();
    // One payment method only: nothing to choose from.
    expect(
      screen.queryByRole("group", { name: "Lọc theo phương thức" }),
    ).not.toBeInTheDocument();
    // A second tap brings the others back.
    fireEvent.click(chip(/Nhà hàng/));
    expect(chip(/Mọi nguồn thu/)).toHaveAttribute("aria-pressed", "true");
    expect(day(/^Hôm nay/).textContent).toBe(everything);
  });

  it("opens the form for the quick search, and clears the address", async () => {
    window.history.replaceState(null, "", "/finance/incomes?new=1&month=x");
    params = new URLSearchParams("new=1");
    showIncomes();
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(window.location.search).toBe("?month=x");
  });
});

describe("expenses per day (FR-F23)", () => {
  const expense = (
    id: string,
    amount: number,
    status: ExpenseRow["status"],
    department = "Bếp",
  ) =>
    ({
      id,
      number: `PC-${id}`,
      expense_date: "2026-12-22",
      amount,
      status,
      description: `Chi ${id}`,
      items: [],
      category_id: "food",
      category: "Thực phẩm",
      department_id: department,
      department,
      account: "Quỹ tiền mặt",
    }) as unknown as ExpenseRow;

  it("keeps what is not paid apart from what is", () => {
    render(
      <ExpensesView
        rows={[
          expense("1", 200_000, "paid"),
          expense("2", 90_000, "paid", "Bar"),
          expense("3", 70_000, "draft"),
        ]}
        catalogs={catalogs}
        canEdit
        defaultDate="2026-12-22"
        today="2026-12-22"
      />,
    );
    expect(day(/^Hôm nay/)).toHaveTextContent(
      /3 khoản.*290\.000.*chưa chi 70\.000/,
    );
    fireEvent.click(
      within(screen.getByRole("group", { name: "Lọc theo bộ phận" })).getByRole(
        "button",
        { name: /Bếp/ },
      ),
    );
    expect(day(/^Hôm nay/)).toHaveTextContent(/2 khoản.*200\.000/);
    expect(screen.getByText(/^Đã chi 200\.000/)).toBeInTheDocument();
  });
});

describe("the ways to the import from Excel (FR-E08)", () => {
  const show = (canEdit = true) =>
    render(
      <ExpensesView
        rows={[]}
        catalogs={catalogs}
        canEdit={canEdit}
        defaultDate="2026-12-22"
        today="2026-12-22"
      />,
    );

  it("opens from its button", async () => {
    show();
    click("Nhập từ Excel");
    expect(
      await screen.findByText("File cần có ba cột: Ngày, Nội dung, Số tiền"),
    ).toBeInTheDocument();
  });

  it("opens from the address, and a plain new=1 opens the form", async () => {
    params = new URLSearchParams("new=excel");
    const { unmount } = show();
    expect(
      await screen.findByText("File cần có ba cột: Ngày, Nội dung, Số tiền"),
    ).toBeInTheDocument();
    unmount();
    params = new URLSearchParams("new=1");
    show();
    expect(await screen.findByLabelText("Hạng mục")).toBeInTheDocument();
  });

  it("is not there for who may only read", () => {
    params = new URLSearchParams("new=excel");
    show(false);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Nhập từ Excel" }),
    ).not.toBeInTheDocument();
  });
});

describe("a link from the overview (FR-D16)", () => {
  const cost = (id: string, department: string) =>
    ({
      id,
      number: `PC-${id}`,
      expense_date: "2026-12-22",
      amount: 100_000,
      description: `Chi ${id}`,
      category_id: "farm",
      category: "Trồng trọt",
      department_id: `id of ${department}`,
      department,
      account: "Sếp trả cuối tháng",
      supplier_name: null,
      status: "paid",
      items: [],
    }) as unknown as ExpenseRow;

  it("shows the expenses of one department, by its name", () => {
    params = new URLSearchParams("department=Vườn");
    render(
      <ExpensesView
        rows={[cost("1", "Vườn"), cost("2", "Ao tôm")]}
        catalogs={catalogs}
        canEdit={false}
        defaultDate="2026-12-22"
        today="2026-12-22"
      />,
    );
    expect(screen.getByText("Chi 1")).toBeInTheDocument();
    expect(screen.queryByText("Chi 2")).toBeNull();
    const chip = screen.getByRole("button", { name: /^Vườn/ });
    expect(chip).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(chip);
    expect(screen.getByText("Chi 2")).toBeInTheDocument();
  });

  it("shows one kind of expense, by its name", () => {
    params = new URLSearchParams("category=Đồ uống");
    render(
      <ExpensesView
        rows={[
          { ...cost("1", "Nhà hàng"), category_id: "d", category: "Đồ uống" },
          cost("2", "Nhà hàng"),
        ]}
        catalogs={catalogs}
        canEdit={false}
        defaultDate="2026-12-22"
        today="2026-12-22"
      />,
    );
    expect(screen.getByText("Chi 1")).toBeInTheDocument();
    expect(screen.queryByText("Chi 2")).toBeNull();
  });

  it("shows the incomes of one source, and all of them for an unknown one", () => {
    params = new URLSearchParams("source=Nhà hàng");
    const { unmount } = showIncomes();
    expect(screen.getByText("Khoản 2")).toBeInTheDocument();
    expect(screen.queryByText("Khoản 1")).toBeNull();
    unmount();
    params = new URLSearchParams("source=Bán cá");
    showIncomes();
    expect(screen.getByText("Khoản 1")).toBeInTheDocument();
  });
});
