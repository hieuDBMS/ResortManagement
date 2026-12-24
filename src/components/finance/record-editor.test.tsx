import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ExpenseEditor } from "@/components/finance/expense-editor";
import { IncomeEditor } from "@/components/finance/income-editor";
import { clearAllDrafts } from "@/lib/finance/drafts";

const saveIncome = vi.fn();
const saveExpense = vi.fn();
vi.mock("@/app/(manager)/finance/actions", () => ({
  saveIncome: (data: FormData) => saveIncome(data),
  saveExpense: (data: FormData) => saveExpense(data),
}));

const CATALOGS = {
  hiddenIncomeCategories: [],
  incomeCategories: [{ id: "room", name: "Tiền phòng" }],
  expenseCategories: [{ id: "food", name: "Thực phẩm" }],
  departments: [{ id: "bep", name: "Bếp" }],
  paymentMethods: [],
  accounts: [],
  known: [],
};
const props = { catalogs: CATALOGS, onClose: vi.fn(), onDone: vi.fn() };

const totalOnly = () =>
  fireEvent.click(screen.getByRole("button", { name: "Chỉ ghi tổng tiền" }));
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

/** What a phone does before it closes a tab in the background. */
function hidePage() {
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  hidden.mockRestore();
}
const restore = () =>
  fireEvent.click(screen.getByRole("button", { name: "Dùng lại" }));
const requestId = () =>
  document.querySelector<HTMLInputElement>("[name=request_id]")!.value;

beforeEach(() => {
  sessionStorage.clear();
  saveIncome.mockReset();
  saveExpense.mockReset();
  props.onDone.mockReset();
});
afterEach(() => vi.restoreAllMocks());

describe("drafts of a new record (NFR-10)", () => {
  it("offers what was typed after the page was closed, with the same id", () => {
    const first = render(
      <IncomeEditor {...props} defaults={{ income_date: "2026-12-18" }} />,
    );
    expect(screen.queryByText(/nội dung chưa lưu/)).toBeNull();
    totalOnly();
    type("Diễn giải", "Phòng 101");
    type("Số tiền", "1.250.000");
    const id = requestId();
    hidePage();
    first.unmount();

    render(<IncomeEditor {...props} defaults={{}} />);
    expect(screen.getByLabelText("Diễn giải")).toHaveValue("");
    restore();
    expect(screen.getByLabelText("Diễn giải")).toHaveValue("Phòng 101");
    expect(screen.getByLabelText("Số tiền")).toHaveValue("1.250.000");
    expect(screen.getByLabelText("Ngày thu")).toHaveValue("2026-12-18");
    // So that a save whose answer was lost cannot be recorded twice.
    expect(requestId()).toBe(id);
  });

  it("brings back items that are only half typed", () => {
    const first = render(<ExpenseEditor {...props} defaults={{}} />);
    type("Tên món 1", "Mực");
    hidePage();
    first.unmount();

    render(<ExpenseEditor {...props} defaults={{}} />);
    restore();
    expect(screen.getByLabelText("Tên món 1")).toHaveValue("Mực");
    expect(screen.getByLabelText("Đơn giá món 1")).toHaveValue("");
  });

  it("brings back what was sold, also of a split receipt (FR-F25)", () => {
    const first = render(<IncomeEditor {...props} defaults={{}} />);
    type("Tên món 1", "Phòng VIP 2");
    type("Số lượng món 1", "2");
    type("Đơn giá món 1", "900000");
    fireEvent.click(
      screen.getByRole("button", { name: "Tách nhiều nguồn thu" }),
    );
    type("Tên món 1, khoản 2", "Nước suối");
    hidePage();
    first.unmount();

    render(<IncomeEditor {...props} defaults={{}} />);
    restore();
    expect(screen.getByLabelText("Đơn giá món 1, khoản 1")).toHaveValue(
      "900.000",
    );
    expect(screen.getByText("Tổng khoản 1").parentElement).toHaveTextContent(
      "1.800.000",
    );
    expect(screen.getByLabelText("Tên món 1, khoản 2")).toHaveValue(
      "Nước suối",
    );
    expect(screen.getByLabelText("Đơn giá món 1, khoản 2")).toHaveValue("");
  });

  it("keeps nothing once saved, for an edit, or after sign-in", async () => {
    saveIncome.mockResolvedValue({ ok: true, message: "Đã ghi." });
    const first = render(<IncomeEditor {...props} defaults={{}} />);
    type("Diễn giải", "Phòng 101");
    hidePage();
    expect(sessionStorage).toHaveLength(1);
    fireEvent.submit(document.querySelector("form")!);
    await vi.waitFor(() => expect(props.onDone).toHaveBeenCalled());
    expect(sessionStorage).toHaveLength(0);
    first.unmount();

    const edit = render(<IncomeEditor {...props} defaults={{ id: "i1" }} />);
    type("Diễn giải", "Sửa");
    hidePage();
    expect(sessionStorage).toHaveLength(0);
    edit.unmount();

    render(<IncomeEditor {...props} defaults={{}} />);
    type("Diễn giải", "Phòng 102");
    hidePage();
    clearAllDrafts();
    expect(sessionStorage).toHaveLength(0);
  });
});
