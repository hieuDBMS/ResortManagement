import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { InBook } from "@/components/finance/book";
import { ExpenseEditor } from "@/components/finance/expense-editor";
import { IncomeEditor } from "@/components/finance/income-editor";
import { clearAllDrafts } from "@/lib/finance/drafts";
import { cashDefaults } from "@/lib/finance/forms";
import type { FinanceCatalogs } from "@/lib/finance/types";

const saveIncome = vi.fn();
const saveExpense = vi.fn();
vi.mock("@/app/(manager)/finance/actions", () => ({
  saveIncome: (data: FormData) => saveIncome(data),
  saveExpense: (data: FormData) => saveExpense(data),
}));

const CATALOGS = {
  hiddenIncomeCategories: [],
  incomeCategories: [
    { id: "room", name: "Tiền phòng" },
    { id: "bar", name: "Quầy bar" },
  ],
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

describe("the forms of the fish (FR-F29)", () => {
  const FISH = {
    ...CATALOGS,
    incomeCategories: [{ id: "fish", name: "Bán cá" }],
    departments: [{ id: "pond", name: "Ao cá" }],
    paymentMethods: [
      { id: "cash", name: "Tiền mặt", kind: "cash", default_account_id: "own" },
      {
        id: "ck",
        name: "Chuyển khoản",
        kind: "bank",
        default_account_id: "own",
      },
    ],
    accounts: [
      { id: "own", name: "Tiền bán cá", kind: "clearing" },
      { id: "owed", name: "Sếp trả cuối tháng", kind: "clearing" },
      { id: "settled", name: "Sếp đã trả", kind: "clearing" },
    ],
  } satisfies FinanceCatalogs;
  const sent = (name: string) =>
    document.querySelector<HTMLInputElement>(`[name=${name}]`)!.value;

  it("ask for no department where there is one, and send it", () => {
    render(
      <InBook book="fish">
        <ExpenseEditor {...props} catalogs={FISH} defaults={{}} />
      </InBook>,
    );
    expect(screen.getByRole("dialog")).toHaveAccessibleName(
      "Tạo khoản chi tôm, cá",
    );
    expect(screen.queryByLabelText("Bộ phận")).toBeNull();
    expect(
      document.querySelector<HTMLInputElement>("[name=department_id]"),
    ).toHaveValue("pond");
  });

  it("ask who pays, and take the boss until somebody says otherwise (FR-F30)", () => {
    render(
      <InBook book="fish">
        <ExpenseEditor
          {...props}
          catalogs={FISH}
          defaults={{ status: "paid", ...cashDefaults(FISH) }}
        />
      </InBook>,
    );
    const payer = screen.getByLabelText<HTMLSelectElement>("Ai trả");
    expect([...payer.options].map(({ text }) => text)).toEqual([
      "Chọn người trả",
      "Tiền bán cá",
      "Sếp trả cuối tháng",
    ]);
    expect(payer).toHaveValue("owed");
    // Paid by bank transfer, yet still by the boss; and no fund runs out of cash.
    type("Phương thức (không bắt buộc)", "ck");
    expect(payer).toHaveValue("owed");
    expect(screen.queryByText(/Tiền mặt không đủ/)).toBeNull();
  });

  it("ask how an income was paid, not where it goes: there is one place", () => {
    render(
      <InBook book="fish">
        <IncomeEditor
          {...props}
          catalogs={FISH}
          defaults={{ category_id: "fish", ...cashDefaults(FISH) }}
        />
      </InBook>,
    );
    expect(screen.queryByLabelText("Vào quỹ")).toBeNull();
    expect(sent("account_id")).toBe("own");
    type("Phương thức", "ck");
    // Nor can one source be split into several.
    expect(screen.queryByText("Tách nhiều nguồn thu")).toBeNull();
    expect(sent("payment_method_id")).toBe("ck");
    expect(sent("account_id")).toBe("own");
  });

  it("keep what was typed apart from the resort's", () => {
    const first = render(
      <InBook book="fish">
        <IncomeEditor {...props} catalogs={FISH} defaults={{}} />
      </InBook>,
    );
    expect(document.querySelector<HTMLInputElement>("[name=book]")).toHaveValue(
      "fish",
    );
    totalOnly();
    type("Số tiền", "9.000.000");
    hidePage();
    first.unmount();

    const resort = render(<IncomeEditor {...props} defaults={{}} />);
    expect(screen.queryByText(/nội dung chưa lưu/)).toBeNull();
    resort.unmount();
    render(
      <InBook book="fish">
        <IncomeEditor {...props} catalogs={FISH} defaults={{}} />
      </InBook>,
    );
    expect(screen.getByText(/nội dung chưa lưu/)).toBeInTheDocument();
  });
});
