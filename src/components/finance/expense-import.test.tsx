import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ExpenseImport } from "@/components/finance/expense-import";
import type { ImportPlaces } from "@/lib/finance/expense-import";
import type { FinanceCatalogs } from "@/lib/finance/types";

const importExpenses = vi.fn();
const importContext = vi.fn();
vi.mock("@/app/(manager)/finance/actions", () => ({
  importExpenses: (...a: unknown[]) => importExpenses(...a),
  importContext: (...a: unknown[]) => importContext(...a),
}));
const readWorkbook = vi.fn();
vi.mock("read-excel-file/browser", () => ({
  default: (...a: unknown[]) => readWorkbook(...a),
}));

const catalogs: FinanceCatalogs = {
  hiddenIncomeCategories: [],
  incomeCategories: [],
  expenseCategories: [],
  departments: [],
  paymentMethods: [
    { id: "cash", name: "Tiền mặt", kind: "cash", default_account_id: "fund" },
  ],
  accounts: [{ id: "fund", name: "Quỹ tiền mặt", kind: "cash" }],
};

/** All areas, whichever book the file is opened from (FR-F29). */
const places: ImportPlaces = {
  departments: [
    { id: "garden", name: "Vườn", book: "garden" },
    { id: "kitchen", name: "Nhà hàng", book: "resort" },
    { id: "pond", name: "Ao tôm", book: "fish" },
  ],
  categories: [
    { id: "food", name: "Thực phẩm", book: "resort" },
    { id: "garden-days", name: "Chi hằng ngày", book: "garden" },
    { id: "hen-days", name: "Chi hằng ngày", book: "poultry" },
    { id: "pond-days", name: "Chi hằng ngày", book: "fish" },
  ],
  funds: [{ id: "fund", name: "Quỹ tiền mặt", kind: "cash" }],
  cash: "fund",
};
const inBooks = (...recorded: object[]) =>
  importContext.mockResolvedValue({ data: { places, recorded }, error: null });

const HEAD = ["Ngày", "Nội dung", "Số tiền"];
const FILE = [
  {
    sheet: "Vườn",
    data: [
      HEAD,
      ["02/12/2026", "Xăng máy cắt cỏ", 100],
      ["02/12/2026", "10 gói thuốc", 80],
      ["11/12 (?)", "Dầu", 57],
      ["Tổng cộng", null, 237],
    ],
  },
  {
    sheet: "gà",
    data: [HEAD, ["08/12/2026", "2 bao cám viên", 700], ["09/12/2026", "Men"]],
  },
];

const onDone = vi.fn();
const text = () => document.body.textContent!.replace(/\s/g, " ");
const save = () => screen.getByRole("button", { name: /^Ghi \d|^Không có/ });
async function open(name = "so.xlsx") {
  render(
    <ExpenseImport
      catalogs={catalogs}
      today="2026-12-29"
      onClose={() => {}}
      onDone={onDone}
    />,
  );
  pick(name);
  await waitFor(() =>
    expect(screen.queryByText("Đang đọc file...")).toBeNull(),
  );
}
const pick = (name: string) =>
  fireEvent.change(screen.getByLabelText("Chọn file Excel"), {
    target: { files: [new File(["x"], name)] },
  });

beforeEach(() => {
  onDone.mockReset();
  importExpenses.mockReset().mockResolvedValue({ ok: true, message: "Đã ghi" });
  importContext.mockReset();
  inBooks();
  readWorkbook.mockReset().mockResolvedValue(FILE);
});

describe("ExpenseImport (FR-E08)", () => {
  it("shows every day of every sheet before anything is saved", async () => {
    await open();
    expect(text()).toContain("so.xlsx: 3 khoản sẽ ghi, 1 dòng chưa đọc được.");
    const garden = screen.getByRole("region", { name: "Phần Vườn" });
    expect(garden).toHaveTextContent("Khớp dòng tổng cộng trong file.");
    expect(garden).toHaveTextContent("Ngày có dấu (?)");
    expect(
      within(garden).getByLabelText("Bộ phận của phần Vườn"),
    ).toHaveDisplayValue("Vườn");
    const hens = screen.getByRole("region", { name: "Phần gà" });
    expect(
      within(hens).getByLabelText("Bộ phận của phần gà"),
    ).toHaveDisplayValue("Nuôi gà (thêm mới)");
    expect(hens).toHaveTextContent("Thiếu số tiền.");
    expect(
      within(hens).getByLabelText("Hạng mục của phần gà"),
    ).toHaveDisplayValue("Chi hằng ngày");
    expect(importContext).toHaveBeenCalledWith("2026-12-02", "2026-12-11");
    expect(importExpenses).not.toHaveBeenCalled();
    expect(save().textContent!.replace(/\s/g, " ")).toBe(
      "Ghi 3 khoản chi · 937.000 ₫",
    );
  });

  it("sends every sheet to the book of its area (FR-F29)", async () => {
    await open();
    const garden = screen.getByRole("region", { name: "Phần Vườn" });
    const hens = screen.getByRole("region", { name: "Phần gà" });
    expect(garden).toHaveTextContent("Vào sổ Trồng trọt, sếp trả cuối tháng");
    expect(hens).toHaveTextContent("Vào sổ Gà vịt, sếp trả cuối tháng");
    fireEvent.change(within(hens).getByLabelText(/^Bộ phận/), {
      target: { value: "pond" },
    });
    expect(hens).toHaveTextContent("Vào sổ Tôm, cá");
    fireEvent.click(save());
    await waitFor(() => expect(importExpenses).toHaveBeenCalled());
    expect(importExpenses.mock.calls[0][0].expenses.at(-1)).toMatchObject({
      department: { id: "pond" },
      category: { id: "pond-days" },
    });
  });

  it("asks for a fund only when the restaurant spent something (FR-F30)", async () => {
    await open();
    expect(screen.queryByLabelText("Nhà hàng chi từ")).toBeNull();
    fireEvent.change(screen.getByLabelText("Bộ phận của phần gà"), {
      target: { value: "kitchen" },
    });
    const payer = screen.getByLabelText("Nhà hàng chi từ");
    expect(payer).toHaveDisplayValue("Quỹ tiền mặt");
    // What the manager chooses stays.
    fireEvent.change(payer, { target: { value: "boss" } });
    fireEvent.change(screen.getByLabelText("Bộ phận của phần Vườn"), {
      target: { value: "kitchen" },
    });
    expect(payer).toHaveDisplayValue("Sếp trả cuối tháng");
  });

  it("adds no second department to an area that is not divided", async () => {
    readWorkbook.mockResolvedValue([
      { sheet: "Ruộng lúa", data: [HEAD, ["02/12/2026", "Giống lúa", 900]] },
    ]);
    await open();
    const field = screen.getByLabelText("Bộ phận của phần Ruộng lúa");
    expect(field).toHaveDisplayValue("Vườn");
    expect(field).not.toHaveTextContent("thêm mới");
  });

  it("saves the days that are chosen", async () => {
    await open();
    const [, second] = screen.getAllByRole("checkbox", { name: /^Ghi / });
    fireEvent.click(second); // 11/12
    fireEvent.click(save());
    await waitFor(() => expect(onDone).toHaveBeenCalledWith("Đã ghi"));
    expect(importExpenses.mock.calls[0][0]).toMatchObject({
      account_id: "boss",
      payment_method_id: "cash",
      expenses: [
        {
          expense_date: "2026-12-02",
          department: { id: "garden" },
          category: { id: "garden-days" },
          description: "Chi phí vườn",
          items: [
            { name: "Xăng máy cắt cỏ", unit_price: 100_000 },
            { name: "Thuốc", quantity: 10, unit: "gói", unit_price: 8_000 },
          ],
        },
        {
          expense_date: "2026-12-08",
          department: { name: "Nuôi gà" },
          category: { id: "hen-days" },
        },
      ],
    });
  });

  it("leaves out what is in the books, and says so", async () => {
    inBooks({
      expense_date: "2026-12-02",
      department_id: "garden",
      department: "Vườn",
      description: "Chi phí vườn",
      amount: 180_000,
      items: [
        { name: "Xăng máy cắt cỏ", quantity: 1, unit: "", unit_price: 100_000 },
        { name: "Thuốc", quantity: 10, unit: "gói", unit_price: 8_000 },
      ],
    });
    await open();
    expect(text()).toContain("2 dòng đã có trong sổ nên bỏ qua");
    expect(screen.getByText("Đã có trong sổ")).toBeInTheDocument();
    expect(
      screen.getAllByRole("checkbox", { name: /^Ghi / })[0],
    ).toBeDisabled();
    fireEvent.click(save());
    await waitFor(() => expect(importExpenses).toHaveBeenCalled());
    expect(importExpenses.mock.calls[0][0].expenses).toHaveLength(2);
  });

  it("points at a line that may be recorded twice, and lets it be taken out", async () => {
    inBooks({
      expense_date: "2026-12-02",
      department_id: "kitchen",
      department: "Nhà hàng",
      description: "Đi chợ",
      amount: 100_000,
      items: [{ name: "Đổ xăng", quantity: 1, unit: "", unit_price: 100_000 }],
    });
    await open();
    expect(text()).toContain(
      "Cùng ngày, cùng tiền với “Đổ xăng” của Nhà hàng.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Bỏ dòng này" }));
    expect(save()).toHaveTextContent("837.000");
    fireEvent.click(screen.getByRole("button", { name: "Ghi lại dòng này" }));
    expect(save()).toHaveTextContent("937.000");
  });

  it("follows the unit of the amounts", async () => {
    await open();
    fireEvent.change(screen.getByLabelText("Số tiền trong file"), {
      target: { value: "d" },
    });
    expect(save().textContent!.replace(/\s/g, " ")).toBe(
      "Ghi 3 khoản chi · 937 ₫",
    );
  });

  it("wants a department for a sheet whose name says none", async () => {
    readWorkbook.mockResolvedValue([
      { sheet: "Sheet1", data: [HEAD, ["02/12/2026", "Rau", 100]] },
    ]);
    await open();
    fireEvent.click(save());
    expect(text()).toContain("Chọn bộ phận cho từng phần của file.");
    fireEvent.change(screen.getByLabelText("Bộ phận của phần Sheet1"), {
      target: { value: "kitchen" },
    });
    fireEvent.click(save());
    expect(text()).toContain("Chọn hạng mục cho từng phần của file.");
    fireEvent.change(screen.getByLabelText("Hạng mục của phần Sheet1"), {
      target: { value: "food" },
    });
    fireEvent.click(save());
    await waitFor(() => expect(importExpenses).toHaveBeenCalled());
    expect(importExpenses.mock.calls[0][0]).toMatchObject({
      account_id: "fund",
      expenses: [{ department: { id: "kitchen" }, category: { id: "food" } }],
    });
  });

  it("keeps the choices, and the id of the save, when the answer is lost", async () => {
    await open();
    importExpenses.mockRejectedValueOnce(new Error("offline"));
    fireEvent.click(save());
    await waitFor(() => expect(text()).toContain("Mất kết nối khi đang lưu."));
    await waitFor(() => expect(save()).toBeEnabled());
    fireEvent.click(save());
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const [first, second] = importExpenses.mock.calls;
    expect(second[0]).toEqual(first[0]);
  });

  it("shows nothing to save when the books could not be compared", async () => {
    importContext.mockRejectedValue(new Error("offline"));
    await open();
    expect(text()).toContain("Chưa so được với sổ");
    expect(
      screen.getByRole("button", { name: "Chọn file để xem trước" }),
    ).toBeDisabled();
  });

  it("refuses another kind of file and one that cannot be read", async () => {
    await open("so.xls");
    expect(text()).toContain("Chỉ nhận file Excel .xlsx.");
    readWorkbook.mockRejectedValue(new Error("not a zip"));
    pick("so.xlsx");
    await waitFor(() => expect(text()).toContain("Không đọc được file này."));
    expect(importContext).not.toHaveBeenCalled();
  });
});
