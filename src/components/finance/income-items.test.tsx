import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  IncomeForm,
  type IncomeDefaults,
} from "@/components/finance/income-form";
import { IncomesView } from "@/components/finance/incomes-view";
import { knownItems } from "@/lib/finance/sales";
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
    { id: "shrimp", name: "Bán tôm" },
  ],
  expenseCategories: [],
  departments: [],
  paymentMethods: [
    { id: "cash", name: "Tiền mặt", kind: "cash", default_account_id: "fund" },
  ],
  accounts: [{ id: "fund", name: "Quỹ tiền mặt", kind: "cash" }],
};
const dishes = [
  { name: "Nước suối", price: 15_000 },
  { name: "Lẩu cá lăng", price: 550_000 },
  { name: "Cá lăng kho tộ", price: 280_000 },
];
const start = {
  income_date: "2026-12-13",
  payment_method_id: "cash",
  account_id: "fund",
  category_id: "fb",
};
const water = { name: "Nước suối", quantity: 3, unit: "", unit_price: 15_000 };
const tea = { name: "Trà đá", quantity: 1, unit: "", unit_price: 0 };

const show = (defaults: IncomeDefaults = {}) =>
  render(
    <IncomeForm
      catalogs={catalogs}
      known={knownItems(dishes, [])}
      defaults={{ ...start, ...defaults }}
      onDone={vi.fn()}
    />,
  );
const field = (label: string | RegExp) => screen.getByLabelText(label);
const type = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));
const press = (label: string, key: string) =>
  fireEvent.keyDown(field(label), { key });
/** The drop-downs of the form have options, too. */
const offered = () =>
  within(screen.getByRole("listbox")).getAllByRole("option");
const total = () => screen.getByText("Tổng tiền").parentElement;
const saveButton = () =>
  screen.getByRole("button", { name: /^(Ghi khoản thu|Lưu thay đổi)/ });
async function sent() {
  fireEvent.submit(field("Ngày thu").closest("form")!);
  await waitFor(() => expect(saveIncome).toHaveBeenCalled());
  const data = saveIncome.mock.lastCall![0] as FormData;
  return {
    data,
    items: JSON.parse((data.get("items") as string) ?? "null"),
    parts: JSON.parse((data.get("parts") as string) ?? "null"),
  };
}

beforeEach(() => {
  saveIncome.mockReset().mockResolvedValue({ ok: true, message: "Đã ghi." });
});

describe("typing what was sold (FR-F25)", () => {
  it("starts with a list; its total is the amount, on the button too", async () => {
    show();
    type("Tên món 1", "Bánh canh gà");
    type("Số lượng món 1", "2");
    type("Đơn giá món 1", "45000");
    expect(total()).toHaveTextContent("90.000");
    expect(saveButton()).toHaveTextContent(/Ghi khoản thu · 90\.000/);
    expect((await sent()).items).toEqual([
      { name: "Bánh canh gà", quantity: 2, unit: "", unit_price: 45_000 },
    ]);
  });

  it("offers the dishes of the menu with their price while typing", async () => {
    show();
    const name = field("Tên món 1");
    expect(name).toHaveRole("combobox");
    expect(screen.queryByRole("listbox")).toBeNull();
    type("Tên món 1", "ca lang");
    const options = offered();
    expect(options.map((o) => o.textContent!.replace(/\s/g, " "))).toEqual([
      "Cá lăng kho tộ280.000 ₫",
      "Lẩu cá lăng550.000 ₫",
    ]);

    fireEvent.click(options[1]);
    expect(name).toHaveValue("Lẩu cá lăng");
    expect(field("Đơn giá món 1")).toHaveValue("550.000");
    // The number is what is left to say.
    expect(field("Số lượng món 1")).toHaveFocus();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("works with the keyboard, and keeps a name the menu does not have", () => {
    show();
    type("Tên món 1", "nuoc");
    press("Tên món 1", "ArrowDown");
    expect(offered()).toHaveLength(1);
    expect(offered()[0]).toHaveAttribute("aria-selected", "true");
    press("Tên món 1", "Enter");
    expect(field("Tên món 1")).toHaveValue("Nước suối");
    press("Số lượng món 1", "Enter");
    expect(field("Tên món 2")).toHaveFocus();

    // Enter without a choice takes what was typed, never the first suggestion.
    type("Tên món 2", "Cá lăng");
    press("Tên món 2", "Enter");
    expect(field("Tên món 2")).toHaveValue("Cá lăng");
    type("Tên món 2", "Cá lăng");
    press("Tên món 2", "Escape");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("needs no description: the bill is called by its source or its items", async () => {
    show();
    const text = field(/^Diễn giải/);
    expect(text).toHaveAttribute("placeholder", "Thanh toán hóa đơn nhà hàng");
    expect(text).not.toBeRequired();
    fireEvent.change(field("Nguồn thu"), { target: { value: "shrimp" } });
    expect(text).toBeRequired();
    expect(field("Tên món 1")).toHaveAttribute("placeholder", "Ví dụ: Tôm");
    expect(field("Đơn vị món 1")).toHaveAttribute("placeholder", "kg");

    type("Tên món 1", "Tôm thẻ");
    type("Đơn giá món 1", "180000");
    expect(field(/^Diễn giải/)).toHaveAttribute("placeholder", "Tôm thẻ");
    const { data } = await sent();
    expect(data.get("description")).toBe("");
    expect(data.get("default_description")).toBe("Tôm thẻ");
  });

  it("still takes only a total, which then needs a description", async () => {
    show();
    click("Chỉ ghi tổng tiền");
    type("Số tiền", "6240000");
    expect(field("Diễn giải")).toBeRequired();
    const { data } = await sent();
    expect(data.get("amount")).toBe("6240000");
    expect(data.has("items")).toBe(false);
  });
});

describe("a scanned bill (FR-F08, FR-F25)", () => {
  it("shows each dish as a row to read, a free one too", async () => {
    show({ amount: 45_000, items: [water, tea] });
    expect(
      screen
        .getAllByRole("button", { name: /^Sửa món/ })
        .map((row) => row.textContent!.replace(/\s/g, " ")),
    ).toEqual(["1Nước suối3 × 15.000 ₫45.000 ₫", "2Trà đá1 × 0 ₫0 ₫"]);
    expect(saveButton()).toBeEnabled();
    expect((await sent()).items).toEqual([water, tea]);
  });

  it("puts the accents of a known dish right, never those of a saved one", () => {
    const read = { ...water, name: "nuoc suối" };
    show({ items: [read, tea] });
    expect(screen.getByText("Nước suối")).toBeInTheDocument();
    cleanup();
    show({ id: "i", amount: 45_000, items: [read, tea] });
    expect(screen.getByText("nuoc suối")).toBeInTheDocument();
  });

  it("cannot be saved while the dishes miss the total of the bill", () => {
    show({ amount: 60_000, items: [water, tea] });
    expect(screen.getByRole("status")).toHaveTextContent(/thiếu 15\.000/);
    expect(saveButton()).toBeDisabled();
    type("Đơn giá món 2", "15000");
    expect(saveButton()).toBeEnabled();
  });
});

describe("one receipt, several sources, each with its items (FR-F09, FR-F25)", () => {
  const night = {
    name: "Phòng VIP 2",
    quantity: 2,
    unit: "đêm",
    unit_price: 900_000,
  };

  it("sends the items of each part and its own words", async () => {
    show({
      amount: 1_845_000,
      parts: [
        {
          category_id: "room",
          amount: 1_800_000,
          description: "",
          items: [night],
        },
        { category_id: "fb", amount: 45_000, description: "", items: [water] },
      ],
    });
    expect(field("Diễn giải khoản 1")).toHaveAttribute(
      "placeholder",
      "Phòng VIP 2",
    );
    expect((await sent()).parts).toEqual([
      {
        category_id: "room",
        amount: 1_800_000,
        description: "",
        default_description: "Phòng VIP 2",
        items: [night],
      },
      {
        category_id: "fb",
        amount: 45_000,
        description: "",
        default_description: "Thanh toán hóa đơn nhà hàng",
        items: [water],
      },
    ]);
  });

  it("splits a list in two and puts it together again", async () => {
    show({ amount: 1_800_000, items: [night], category_id: "room" });
    click("Tách nhiều nguồn thu");
    expect(field("Tên món 1, khoản 1")).toHaveValue("Phòng VIP 2");
    type("Tên món 1, khoản 2", "Nước suối");
    type("Đơn giá món 1, khoản 2", "15000");
    // More than the bill said: pointed out, for the person to decide.
    expect(screen.getByRole("status")).toHaveTextContent(/Lệch 15\.000/);

    // One part may have only a total: it becomes one line of the list.
    fireEvent.change(field("Nguồn thu khoản 2"), { target: { value: "fb" } });
    click("Gộp thành một khoản");
    expect(total()).toHaveTextContent("1.815.000");
    expect(field("Nguồn thu")).toHaveValue("room");
    expect((await sent()).items).toEqual([night, { ...water, quantity: 1 }]);
  });

  it("turns a part with only a total into one line when merged", async () => {
    show({
      parts: [
        {
          category_id: "room",
          amount: 1_800_000,
          description: "",
          items: [night],
        },
        { category_id: "fb", amount: 675_000, description: "Đồ ăn" },
      ],
    });
    expect(field("Số tiền khoản 2")).toHaveValue("675.000");
    click("Gộp thành một khoản");
    expect((await sent()).items).toEqual([
      night,
      { name: "Đồ ăn", quantity: 1, unit: "", unit_price: 675_000 },
    ]);
  });
});

const row: IncomeRow = {
  id: "i1",
  number: "PT-2612-0001",
  income_date: "2026-12-13",
  amount: 45_000,
  description: "Thanh toán hóa đơn nhà hàng · CT 130015",
  items: [water, tea],
  category_id: "fb",
  category: "Nhà hàng",
  payment_method_id: "cash",
  payment_method: "Tiền mặt",
  account_id: "fund",
  account: "Quỹ tiền mặt",
  void_reason: null,
  updated_at: "2026-12-13T03:04:05.123456+00:00",
};
const old: IncomeRow = {
  ...row,
  id: "i2",
  number: "PT-2612-0002",
  amount: 580_000,
  description:
    "Thanh toán hóa đơn nhà hàng · Ghi chú: lẩu cá lăng, cơm x2 · CT 130001",
  items: [],
};
const view = (rows = [row, old], canEdit = true) =>
  render(
    <IncomesView
      rows={rows}
      catalogs={catalogs}
      dishes={dishes}
      canEdit={canEdit}
      defaultDate="2026-12-13"
      today="2026-12-13"
    />,
  );

describe("the list of incomes", () => {
  it("opens the prices under a row, for readers too", () => {
    view([row, old], false);
    const toggle = screen.getByRole("button", { name: /^Giá 2 món của/ });
    expect(toggle).toHaveTextContent("2 món:Nước suối, Trà đá");
    fireEvent.click(toggle);
    const table = screen.getByRole("table", { name: "Giá các món" });
    expect(within(table).getByText(/3 × 15\.000/)).toBeInTheDocument();
    expect(within(table).getAllByRole("row").at(-1)).toHaveTextContent(
      "45.000",
    );
    fireEvent.click(toggle);
    expect(screen.queryByRole("table", { name: "Giá các món" })).toBeNull();
  });

  it("finds an income by a dish", () => {
    view();
    fireEvent.change(field("Tìm khoản thu"), { target: { value: "tra da" } });
    expect(screen.getByText("PT-2612-0001")).toBeInTheDocument();
    expect(screen.queryByText("PT-2612-0002")).toBeNull();
  });
});

describe("editing the items of a saved income (FR-F06, FR-F25)", () => {
  const edit = async (one: IncomeRow) => {
    view();
    click(new RegExp(`^Sửa ${one.number}`));
    await screen.findByText("Chưa có thay đổi");
  };

  it("says what changed, with the amount before, and undoes it", async () => {
    await edit(row);
    type("Số lượng món 1", "4");
    expect(screen.getByText("Đã đổi: Số tiền, Các món")).toBeInTheDocument();
    expect(screen.getByText(/^Trước: 45\.000/)).toBeInTheDocument();
    click("Hoàn tác");
    expect(field("Số lượng món 1")).toHaveValue("3");
    expect(saveButton()).toBeDisabled();
  });

  it("starts the list of an older bill with the dishes in its note", async () => {
    await edit(old);
    expect(field("Số tiền")).toHaveValue("580.000");
    click("Ghi chi tiết giá từng món");
    expect(field("Tên món 1")).toHaveValue("Lẩu cá lăng");
    expect(field("Đơn giá món 1")).toHaveValue("550.000");
    expect(field("Tên món 2")).toHaveValue("Cơm");
    expect(field("Số lượng món 2")).toHaveValue("2");
    // The amount stays what was paid until the prices agree with it.
    expect(screen.getByText("Đã đổi: Các món")).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
    type("Đơn giá món 2", "15000");
    expect(saveButton()).toBeEnabled();
  });
});
