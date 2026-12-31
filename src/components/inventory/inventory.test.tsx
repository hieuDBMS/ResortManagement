import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  DocumentEditor,
  type DocumentCatalogs,
} from "@/components/inventory/document-editor";
import { DocumentsView } from "@/components/inventory/documents-view";
import { ItemsView } from "@/components/inventory/items-view";
import { StockView } from "@/components/inventory/stock-view";
import { debtStatus } from "@/components/inventory/suppliers-view";
import type { ScanResult } from "@/lib/finance/scan";
import {
  DOCUMENT_LABELS,
  type StockDocumentType,
  type Supplier,
} from "@/lib/inventory/types";
import {
  BEER,
  KITCHEN,
  MAIN,
  RECEIPT,
  STOCK,
  TODAY,
  uuid,
} from "@/test/inventory-fixtures";

const postDocument = vi.fn();
const voidDocument = vi.fn();
const deleteEntry = vi.fn();
const setInUse = vi.fn();
vi.mock("@/app/(manager)/finance/receipts/actions", () => ({}));
vi.mock("@/app/(manager)/inventory/actions", () => ({
  postDocument: (data: FormData) => postDocument(data),
  voidDocument: (...args: unknown[]) => voidDocument(...args),
  saveItem: vi.fn(),
  saveSupplier: vi.fn(),
  saveCatalogEntry: vi.fn(),
  importItems: vi.fn(),
  deleteEntry: (...args: unknown[]) => deleteEntry(...args),
  setInUse: (...args: unknown[]) => setInUse(...args),
}));
const address = vi.hoisted(() => ({ params: new URLSearchParams() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<object>()),
  useSearchParams: () => address.params,
}));
const sendScan = vi.fn();
vi.mock("@/lib/finance/scan-client", () => ({
  prepareScan: () => {},
  sendScan: (data: FormData) => sendScan(data),
}));

const SUPPLIER: Supplier = {
  id: uuid(41),
  name: "Đại lý Hải Âu",
  tax_code: null,
  contact_name: null,
  phone: null,
  email: null,
  address: null,
  payment_terms_days: 15,
  note: null,
  is_active: true,
  purchased: 960_000,
  owed: 960_000,
  oldest_unpaid: "2026-12-01",
};
const CATALOGS: DocumentCatalogs = {
  stock: STOCK,
  suppliers: [SUPPLIER],
  departments: [],
  today: TODAY,
  warehouses: [
    { id: MAIN, name: "Kho tổng", is_active: true },
    { id: KITCHEN, name: "Kho bếp", is_active: true },
  ],
  categories: [
    {
      id: BEER.category_id,
      name: "Đồ uống",
      is_active: true,
      expense_category_id: uuid(51),
    },
  ],
  finance: {
    hiddenIncomeCategories: [],
    incomeCategories: [],
    expenseCategories: [{ id: uuid(51), name: "Đồ uống" }],
    departments: [{ id: uuid(52), name: "Bếp" }],
    paymentMethods: [],
    accounts: [],
  },
};

const onDone = vi.fn();
const open = (type: StockDocumentType) =>
  render(
    <DocumentEditor
      catalogs={CATALOGS}
      defaults={{ type }}
      onClose={vi.fn()}
      onDone={onDone}
    />,
  );
const picker = () => screen.getByRole("combobox", { name: /Thêm mặt hàng/ });
function pick(query: string) {
  fireEvent.change(picker(), { target: { value: query } });
  fireEvent.keyDown(picker(), { key: "Enter" });
}
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (button: HTMLElement) =>
  act(async () => void fireEvent.click(button));
const save = (name: RegExp) => screen.getByRole("button", { name });
const sent = (call = 0) =>
  JSON.parse(postDocument.mock.calls[call][0].get("document") as string);

beforeEach(() => {
  sessionStorage.clear();
  postDocument.mockReset().mockResolvedValue({ ok: true, message: "Đã ghi" });
  voidDocument.mockReset().mockResolvedValue({ ok: true, message: "Đã xóa" });
  deleteEntry.mockReset().mockResolvedValue({ ok: true, message: "Đã xóa." });
  setInUse.mockReset().mockResolvedValue({ ok: true, message: "Đã ngừng." });
  onDone.mockReset();
});

describe("the form of a stock document", () => {
  it("adds an item with the keyboard and sends what was typed", async () => {
    open("receipt");
    pick("huda");
    type("Số lượng", "2");
    type("Đơn vị", "thùng");
    type("Đơn giá / thùng", "240.000");
    expect(screen.getByLabelText("Thành tiền")).toHaveValue("480.000");
    expect(screen.getByText("= 48 lon")).toBeInTheDocument();
    await click(save(/Lưu phiếu nhập/));
    expect(sent()).toMatchObject({
      type: "receipt",
      warehouse_id: MAIN,
      payment: "none",
      lines: [{ item_id: BEER.id, unit: "thùng", amount: 480_000 }],
    });
    expect(onDone).toHaveBeenCalledWith("Đã ghi");
  });

  it("does not let more go out than there is, over all lines", () => {
    open("issue");
    pick("huda");
    type("Số lượng", "20");
    expect(save(/Lưu phiếu xuất/)).toBeEnabled();
    pick("huda");
    fireEvent.change(screen.getAllByLabelText("Số lượng")[0], {
      target: { value: "11" },
    });
    expect(screen.getAllByText(/Không đủ hàng/).length).toBeGreaterThan(0);
    expect(save(/Lưu phiếu xuất/)).toBeDisabled();
  });

  it("does not add goods that the warehouse does not have", () => {
    open("issue");
    pick("khan tam");
    expect(screen.queryByLabelText("Số lượng")).toBeNull();
    expect(screen.getByRole("option", { name: /Khăn tắm/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("proposes the expense category of the goods", () => {
    open("receipt");
    pick("huda");
    fireEvent.click(screen.getByLabelText("Còn nợ nhà cung cấp"));
    expect(screen.getByLabelText("Hạng mục chi")).toHaveValue(uuid(51));
  });

  it("shows the difference while counting, and sends only what was counted", async () => {
    open("count");
    expect(screen.getByText("Đã đếm 0/3")).toBeInTheDocument();
    type(/^Bia Huda/, "28");
    expect(screen.getByText("−2")).toBeInTheDocument();
    expect(screen.getByText("Đã đếm 1/3")).toBeInTheDocument();
    await click(save(/Duyệt kiểm kê/));
    expect(sent().lines).toEqual([
      expect.objectContaining({ quantity: "28", booked: 30 }),
    ]);
  });

  it("keeps the form and its id when the server does not answer", async () => {
    postDocument.mockRejectedValue(new Error("network"));
    open("issue");
    pick("huda");
    type("Số lượng", "1");
    await click(save(/Lưu phiếu xuất/));
    await click(save(/Lưu phiếu xuất/));
    expect(postDocument).toHaveBeenCalledTimes(2);
    expect(sent(1).id).toBe(sent(0).id);
    expect(screen.getByLabelText("Số lượng")).toHaveValue("1");
    expect(onDone).not.toHaveBeenCalled();
  });

  it("offers a document that was not saved", () => {
    vi.useFakeTimers();
    const first = open("issue");
    pick("huda");
    act(() => void vi.advanceTimersByTime(500));
    first.unmount();
    vi.useRealTimers();
    open("issue");
    fireEvent.click(screen.getByRole("button", { name: "Dùng lại" }));
    expect(screen.getByLabelText("Bỏ Bia Huda")).toBeInTheDocument();
  });
});

describe("the stock screen", () => {
  const cards = () => screen.queryAllByRole("button", { name: /^Thẻ kho/ });

  it("filters what has to be bought, and searches without accents", async () => {
    render(<StockView catalogs={CATALOGS} canEdit />);
    expect(cards()).toHaveLength(3);
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Cần mua \(1\)/ }));
    expect(cards()).toHaveLength(1);
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Tất cả/ }));
    await act(async () => void type("Tìm mặt hàng", "sua tuoi"));
    expect(cards()).toHaveLength(1);
  });

  it("shows staff the stock without a way to change it", () => {
    render(<StockView catalogs={CATALOGS} canEdit={false} />);
    expect(screen.queryByRole("button", { name: /Nhập kho/ })).toBeNull();
    expect(cards()).toHaveLength(3);
  });

  it("starts with what to do when there is nothing yet", () => {
    const stock = { items: [], balances: [], lots: [] };
    render(<StockView catalogs={{ ...CATALOGS, stock }} canEdit />);
    expect(screen.getByText("Bắt đầu quản lý kho")).toBeInTheDocument();
  });
});

describe("the list of documents", () => {
  const DELETED = {
    ...RECEIPT,
    id: uuid(32),
    number: "NK-2612-0002",
    void_reason: "Đã sửa, thay bằng phiếu NK-2612-0003",
  };
  const show = () =>
    render(
      <DocumentsView rows={[RECEIPT, DELETED]} catalogs={CATALOGS} canEdit />,
    );
  async function choose(action: string) {
    const row = screen.getByText(RECEIPT.number).closest("tr")!;
    const menu = within(row).getAllByRole("button").at(-1)!;
    fireEvent.keyDown(menu, { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: action }));
    return within(await screen.findByRole("dialog"));
  }
  /** The form comes after a waiting sheet, which is another dialog. */
  async function edit() {
    await choose("Sửa");
    await screen.findByText(`Sửa phiếu ${RECEIPT.number}`);
    return within(screen.getByRole("dialog"));
  }

  it("opens the form that a link asks for, once (FR-M09)", async () => {
    window.history.replaceState(null, "", "/inventory/documents?new=issue");
    address.params = new URLSearchParams("new=issue");
    show();
    expect(await screen.findByText(DOCUMENT_LABELS.issue.create)).toBeVisible();
    expect(window.location.search).toBe("");
    address.params = new URLSearchParams();
  });

  it("opens nothing for a link that names no form", () => {
    address.params = new URLSearchParams("new=1");
    show();
    expect(screen.queryByRole("dialog")).toBeNull();
    address.params = new URLSearchParams();
  });

  it("keeps what was deleted apart", () => {
    show();
    expect(screen.queryByText(DELETED.number)).toBeNull();
    expect(screen.getByRole("tab", { name: "Tất cả (1)" })).toBeVisible();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Đã xóa (1)" }));
    expect(screen.getByText(DELETED.number)).toBeInTheDocument();
    expect(screen.queryByText(RECEIPT.number)).toBeNull();
  });

  it("deletes without a reason, and leaves the expense when asked to", async () => {
    show();
    const dialog = await choose("Xóa");
    fireEvent.click(dialog.getByRole("checkbox", { name: /Xóa luôn/ }));
    await click(dialog.getByRole("button", { name: "Xóa phiếu" }));
    expect(voidDocument).toHaveBeenCalledWith(RECEIPT.id, "", false);
  });

  it("stays open with the reason when the server refuses", async () => {
    voidDocument.mockResolvedValue({ message: "Không đủ hàng" });
    show();
    const dialog = await choose("Xóa");
    fireEvent.change(dialog.getByLabelText("Lý do (nếu có)"), {
      target: { value: "nhầm" },
    });
    await click(dialog.getByRole("button", { name: "Xóa phiếu" }));
    expect(dialog.getByText("Không đủ hàng")).toBeInTheDocument();
    expect(dialog.getByLabelText("Lý do (nếu có)")).toHaveValue("nhầm");
  });

  it("edits a document with all it says, expense included", async () => {
    show();
    const dialog = await edit();
    expect(dialog.getByLabelText("Còn nợ nhà cung cấp")).toBeChecked();
    fireEvent.change(dialog.getAllByLabelText("Số lượng")[0], {
      target: { value: "3" },
    });
    await click(dialog.getByRole("button", { name: "Lưu thay đổi" }));
    expect(sent()).toMatchObject({
      replaces: RECEIPT.id,
      payment: "draft",
      expense_category_id: uuid(51),
      lines: [
        { item_id: BEER.id, unit: "thùng", quantity: "3", amount: 600_000 },
        { lot_no: "A1", expiry_date: "2026-12-31" },
      ],
    });
    expect(sent().id).not.toBe(RECEIPT.id);
  });

  it("says that the expense goes when it is no longer wanted", async () => {
    show();
    const dialog = await edit();
    fireEvent.click(dialog.getByLabelText("Không ghi"));
    expect(
      dialog.getByText("Khoản chi PC-2612-0001 sẽ bị xóa khi lưu."),
    ).toBeInTheDocument();
  });
});

describe("a photographed receipt", () => {
  const SCAN: ScanResult = {
    kind: "expense",
    date: "2026-12-20",
    amount: 690_000,
    document_number: "0123",
    supplier_name: "đại lý Hải Âu",
    warnings: [],
    items: [
      { name: "Bia Huda", quantity: 2, unit: "thùng", unit_price: 240_000 },
      { name: "Khăn tắm trắng", quantity: 3, unit: "cái", unit_price: 60_000 },
      { name: "Phí giao hàng", quantity: 1, unit: "", unit_price: 30_000 },
    ],
  };
  let photo = 0;
  async function scan(results: ScanResult[]) {
    sendScan.mockResolvedValue({
      results: [results.map((data) => ({ ok: true, data }))],
    });
    photo += 1;
    const file = new File(["x"], `hoa-don-${photo}.pdf`, {
      type: "application/pdf",
    });
    await act(async () => {
      fireEvent.change(screen.getByLabelText("Chọn tệp hóa đơn"), {
        target: { files: [file] },
      });
    });
  }

  it("fills the form, and asks which item an unknown name is", async () => {
    open("receipt");
    pick("sua");
    await scan([SCAN]);
    expect(screen.getByLabelText("Nhà cung cấp (nếu có)")).toHaveValue(
      SUPPLIER.id,
    );
    // What was typed before the photo is still there.
    expect(screen.getByLabelText("Bỏ Sữa tươi")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Bỏ Sữa tươi"));

    expect(screen.getByText("2 dòng chưa chọn mặt hàng")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Khăn tắm" }));
    fireEvent.click(screen.getByRole("button", { name: /Là phí/ }));
    await click(save(/Lưu phiếu nhập/));
    const { lines, ...doc } = sent();
    expect(doc).toMatchObject({ doc_date: "2026-12-20", note: "HĐ 0123" });
    expect(lines).toMatchObject([
      { item_id: BEER.id, unit: "thùng", quantity: "2" },
      { name: "Khăn tắm", unit: "cái", quantity: "3" },
    ]);
    expect(lines[0].amount + lines[1].amount).toBe(690_000);
  });

  it("does not take a unit that the item does not have", async () => {
    open("receipt");
    await scan([
      {
        ...SCAN,
        items: [{ name: "Bia Huda", quantity: 2, unit: "két", unit_price: 1 }],
      },
    ]);
    expect(screen.getByRole("alert")).toHaveTextContent(/chưa có đơn vị “két”/);
    expect(screen.getByLabelText("Đơn vị")).toHaveValue("");
    fireEvent.change(screen.getByLabelText("Đơn vị"), {
      target: { value: "thùng" },
    });
    expect(screen.getByText("= 48 lon")).toBeInTheDocument();
  });

  it("goes through several receipts, each saved on its own", async () => {
    open("receipt");
    await scan([
      { ...SCAN, items: SCAN.items!.slice(0, 1) },
      { ...SCAN, document_number: "0124", items: SCAN.items!.slice(0, 1) },
    ]);
    await click(save(/Lưu phiếu nhập/));
    expect(onDone).not.toHaveBeenCalled();
    await click(save(/Lưu phiếu nhập/));
    expect([sent(0).note, sent(1).note]).toEqual(["HĐ 0123", "HĐ 0124"]);
    expect(sent(1).id).not.toBe(sent(0).id);
    expect(onDone).toHaveBeenCalledWith("Đã lưu 2 phiếu nhập.");
  });

  it("says in which month an old invoice is found, before and after saving", async () => {
    const elsewhere = "Ngày 17/11/2026: xem ở danh sách tháng 11/2026.";
    postDocument.mockResolvedValue({ ok: true, message: "Đã ghi", elsewhere });
    open("receipt");
    const old = { ...SCAN, date: "2026-11-17", items: SCAN.items!.slice(0, 1) };
    await scan([old, { ...old, document_number: "0124" }]);
    expect(screen.getByLabelText("Ngày")).toHaveValue("2026-11-17");
    expect(
      screen.getByText(/nằm ở danh sách tháng 11\/2026.*số tồn đầu/),
    ).toBeInTheDocument();
    await click(save(/Lưu phiếu nhập/));
    await click(save(/Lưu phiếu nhập/));
    expect(onDone).toHaveBeenCalledWith(`Đã lưu 2 phiếu nhập. ${elsewhere}`);
  });
});

describe("deleting an item", () => {
  async function ask() {
    render(<ItemsView catalogs={CATALOGS} canEdit />);
    const row = screen.getByText(BEER.name).closest("tr")!;
    const menu = within(row).getAllByRole("button").at(-1)!;
    fireEvent.keyDown(menu, { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Xóa" }));
    return within(await screen.findByRole("dialog"));
  }

  it("asks first, then deletes", async () => {
    const dialog = await ask();
    expect(deleteEntry).not.toHaveBeenCalled();
    await click(dialog.getByRole("button", { name: "Xóa" }));
    expect(deleteEntry).toHaveBeenCalledWith("items", BEER.id);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("offers to stop using one that documents need", async () => {
    deleteEntry.mockResolvedValue({ message: "x", inUse: true });
    const dialog = await ask();
    await click(dialog.getByRole("button", { name: "Xóa" }));
    await click(dialog.getByRole("button", { name: "Ngừng dùng" }));
    expect(setInUse).toHaveBeenCalledWith("items", BEER.id, false);
  });
});

it("tells a debt that is late from one that is not", () => {
  const label = (patch: Partial<Supplier>) =>
    debtStatus({ ...SUPPLIER, ...patch }, TODAY).label;
  expect(label({})).toBe("Quá hạn 5 ngày");
  expect(label({ payment_terms_days: 20 })).toBe("Còn nợ");
  expect(label({ payment_terms_days: null })).toBe("Còn nợ");
  expect(label({ owed: 0, oldest_unpaid: null })).toBe("Không nợ");
});
