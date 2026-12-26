import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { IncomesView } from "@/components/finance/incomes-view";
import type { LineItem } from "@/lib/finance/items";
import type { FinanceCatalogs, IncomeRow } from "@/lib/finance/types";
import type { SaleDocument, SaleStock } from "@/lib/inventory/sales";

const saveIncome = vi.fn();
const takeStock = vi.fn();
const saveSaleRules = vi.fn();
vi.mock("@/app/(manager)/finance/receipts/actions", () => ({}));
vi.mock("@/app/(manager)/finance/actions", () => ({
  saveIncome: (...args: unknown[]) => saveIncome(...args),
  takeStock: (...args: unknown[]) => takeStock(...args),
  deleteIncomes: vi.fn(),
}));
vi.mock("@/app/(manager)/inventory/actions", () => ({
  saveSaleRules: (...args: unknown[]) => saveSaleRules(...args),
}));

const catalogs: FinanceCatalogs = {
  hiddenIncomeCategories: [],
  incomeCategories: [{ id: "fb", name: "Nhà hàng" }],
  expenseCategories: [],
  departments: [],
  paymentMethods: [
    { id: "cash", name: "Tiền mặt", kind: "cash", default_account_id: "fund" },
  ],
  accounts: [{ id: "fund", name: "Quỹ tiền mặt", kind: "cash" }],
};
const TIGER = "00000000-0000-4000-8000-000000000001";
const WATER = "00000000-0000-4000-8000-000000000002";
const stock: SaleStock = {
  items: [
    {
      id: TIGER,
      name: "Bia Tiger bạc",
      sku: "TIGER",
      base_unit: "lon",
      units: [{ name: "thùng", factor: 24 }],
      is_active: true,
    },
    {
      id: WATER,
      name: "Nước suối",
      sku: "NS",
      base_unit: "chai",
      units: [],
      is_active: true,
    },
  ],
  balances: [
    { item_id: TIGER, warehouse_id: "main", quantity: 30, value: 0 },
    { item_id: WATER, warehouse_id: "main", quantity: 2, value: 0 },
  ],
  links: [],
  warehouses: [
    { id: "main", name: "Kho chính" },
    { id: "bar", name: "Quầy bar" },
  ],
  warehouse: { id: "main", name: "Kho chính" },
  from: "2026-12-10",
};
const sold = (name: string, quantity: number, unit = ""): LineItem => ({
  name,
  quantity,
  unit,
  unit_price: 20_000,
});
const income = (id: string, items: LineItem[], date = "2026-12-18") =>
  ({
    id,
    number: `PT-2612-000${id}`,
    income_date: date,
    amount: 100_000,
    description: `Hóa đơn ${id}`,
    items,
    category_id: "fb",
    category: "Nhà hàng",
    payment_method_id: "cash",
    payment_method: "Tiền mặt",
    account_id: "fund",
    account: "Quỹ tiền mặt",
    void_reason: null,
    updated_at: "2026-12-18T03:04:05+00:00",
  }) satisfies IncomeRow;

function show(
  rows: IncomeRow[],
  {
    documents = [],
    canEdit = true,
  }: { documents?: SaleDocument[]; canEdit?: boolean } = {},
) {
  render(
    <IncomesView
      rows={rows}
      catalogs={catalogs}
      dishes={[]}
      stock={stock}
      saleDocuments={documents}
      canEdit={canEdit}
      defaultDate="2026-12-18"
      today="2026-12-18"
    />,
  );
}
async function openForm(row: IncomeRow) {
  fireEvent.click(
    screen.getByRole("button", {
      name: `Sửa ${row.number}: ${row.description}`,
    }),
  );
  return within(await screen.findByRole("region", { name: "Trừ kho" }));
}
const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));
const textOf = (element: HTMLElement) =>
  element.textContent!.replace(/\s+/g, " ");

beforeEach(() => {
  saveIncome.mockReset().mockResolvedValue({ ok: true, message: "Đã ghi." });
  takeStock.mockReset().mockResolvedValue({ ok: true, message: "Đã trừ." });
  saveSaleRules.mockReset().mockResolvedValue({ ok: true, message: "Đã lưu." });
});

describe("the list says whose goods are still in the stock (FR-I15)", () => {
  const waiting = income("1", [sold("Nước suối", 1)]);
  const taken = income("2", [sold("Nước suối", 3)]);
  const cooked = income("3", [sold("Cá lăng kho tộ", 1)]);
  const older = income("4", [sold("Nước suối", 3)], "2026-12-09");
  const documents = [
    {
      id: "d",
      number: "PX-2612-0007",
      income_id: "2",
      doc_date: "2026-12-18",
      lines: [{ item_id: WATER, quantity: 3 }],
    },
  ];

  it("marks only those, and takes the goods of all at one tap", async () => {
    show([waiting, taken, cooked, older], { documents });
    expect(screen.getAllByText("Chưa trừ kho")).toHaveLength(1);
    expect(
      screen.getByText("1 khoản thu có hàng bán ra chưa trừ kho."),
    ).toBeInTheDocument();
    click("Trừ kho");
    expect(await screen.findByText("Đã trừ.")).toBeInTheDocument();
    expect(takeStock).toHaveBeenCalledWith(["1"]);
  });

  it("says that trying again is safe when the network fails", async () => {
    takeStock.mockRejectedValue(new Error("network"));
    show([waiting]);
    click("Trừ kho");
    expect(
      await screen.findByText(/kho không bị trừ hai lần/),
    ).toBeInTheDocument();
  });

  it("shows what left with an income under its prices", () => {
    show([taken], { documents });
    click("Giá 1 món của PT-2612-0002");
    expect(
      screen.getByText("Đã trừ kho (PX-2612-0007): 3 chai Nước suối."),
    ).toBeInTheDocument();
  });

  it("offers nothing to a person who only reads", () => {
    show([waiting], { canEdit: false });
    expect(screen.getByText("Chưa trừ kho")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Trừ kho" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Món trừ kho" })).toBeNull();
  });
});

describe("the form shows what will leave the stock", () => {
  it("counts in the unit of the stock and points out what is missing", async () => {
    const panel = await openFormOf([
      sold("Bia Tiger bạc", 1, "thùng"),
      sold("Nước suối", 3),
    ]);
    const rows = panel.getAllByRole("listitem").map(textOf);
    expect(rows).toEqual([
      "Bia Tiger bạcCòn lại 6 lon−24 lon",
      "Nước suốiKho còn 2 chai, thiếu 1 chai−3 chai",
    ]);
    expect(panel.getByText(/Khoản thu vẫn lưu được/)).toBeInTheDocument();
  });

  it("asks once what a similar name is and sends the answer with the income", async () => {
    const panel = await openFormOf([sold("Tiger", 2, "két")]);
    fireEvent.click(panel.getByRole("button", { name: "Bia Tiger bạc" }));
    expect(textOf(panel.getAllByRole("listitem")[0])).toContain("−2 lon");
    // One "két" is a case of 24.
    fireEvent.change(panel.getByLabelText("Đơn vị trừ kho của Tiger (két)"), {
      target: { value: "thùng" },
    });
    expect(textOf(panel.getAllByRole("listitem")[0])).toContain("−48 lon");

    // The answer alone is worth saving.
    click(/^Lưu thay đổi/);
    await waitFor(() => expect(saveIncome).toHaveBeenCalled());
    const sent = saveIncome.mock.lastCall![0] as FormData;
    expect(JSON.parse(sent.get("sale_links") as string)).toEqual([
      {
        key: "tiger\nkét",
        name: "Tiger",
        unit: "két",
        item_id: TIGER,
        quantity: 24,
      },
    ]);
  });

  it("stays out of the way of a dish, and lets it be chosen", async () => {
    const panel = await openFormOf([sold("Cá lăng kho tộ", 1)]);
    expect(panel.getByText("Chưa có món nào trừ kho")).toBeInTheDocument();
    expect(panel.queryByRole("group")).toBeNull();
    fireEvent.click(
      panel.getByRole("button", { name: /1 món khác không trừ kho/ }),
    );
    fireEvent.click(panel.getByRole("button", { name: "Sửa Cá lăng kho tộ" }));
    fireEvent.click(
      panel.getByRole("combobox", {
        name: "Mặt hàng trong kho của Cá lăng kho tộ",
      }),
    );
    fireEvent.click(panel.getByRole("option", { name: /Nước suối/ }));
    expect(panel.getByText("Trừ kho 1 mặt hàng")).toBeInTheDocument();
  });

  it("tells when the income was saved but the stock was short", async () => {
    saveIncome.mockResolvedValue({
      ok: true,
      message: "Đã ghi.",
      warning: "Chưa trừ kho: Kho chính chỉ còn 2 chai.",
    });
    await openFormOf([sold("Nước suối", 3)]);
    fireEvent.change(screen.getByLabelText("Ngày thu"), {
      target: { value: "2026-12-17" },
    });
    click(/^Lưu thay đổi/);
    expect(
      await screen.findByText(/Chưa trừ kho: Kho chính chỉ còn 2 chai/),
    ).toBeInTheDocument();
  });

  it("says nothing for a day before the start", async () => {
    show([income("1", [sold("Nước suối", 3)], "2026-12-09")]);
    click(/^Sửa PT-2612-0001: /);
    await screen.findByLabelText("Ngày thu");
    expect(screen.queryByRole("region", { name: "Trừ kho" })).toBeNull();
  });

  async function openFormOf(items: LineItem[]) {
    const row = income("1", items);
    show([row]);
    return openForm(row);
  }
});

it("keeps the choices, the warehouse and the start day in one place", async () => {
  show([income("1", [sold("Tiger", 2), sold("Lẩu cá lăng", 1)])]);
  click("Món trừ kho");
  // The form takes the place of a waiting sheet.
  await screen.findByText("Cần chọn");
  const sheet = within(screen.getByRole("dialog"));
  expect(sheet.getByText("1 món không trừ kho")).toBeInTheDocument();
  fireEvent.click(sheet.getByRole("button", { name: "Sửa Tiger" }));
  fireEvent.click(sheet.getByRole("button", { name: "Bia Tiger bạc" }));
  expect(sheet.getByText("Trừ 1 lon Bia Tiger bạc")).toBeInTheDocument();
  fireEvent.change(sheet.getByLabelText("Trừ ở kho"), {
    target: { value: "bar" },
  });
  fireEvent.click(sheet.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.")).toBeInTheDocument();
  expect(saveSaleRules).toHaveBeenCalledWith({
    links: [
      { key: "tiger\n", name: "Tiger", unit: "", item_id: TIGER, quantity: 1 },
    ],
    warehouse_id: "bar",
    from: "2026-12-10",
  });
});
