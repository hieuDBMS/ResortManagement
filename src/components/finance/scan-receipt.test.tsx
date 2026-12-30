import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ExpensesView } from "@/components/finance/expenses-view";
import { IncomesView } from "@/components/finance/incomes-view";
import type { FinanceCatalogs } from "@/lib/finance/types";

const scanFinanceDocument = vi.fn();
const saveIncome = vi.fn();
const saveExpense = vi.fn();
// A network failure is a plain rejected promise: vi.fn reports rejections it
// returns as test failures, even when the component catches them.
let offline = false;
/** Receipts per file name; other files hold one (FR-F14). */
let perPhoto: Record<string, number> = {};
/** File names of each request. */
let requests: string[][] = [];
vi.mock("@/lib/finance/scan-client", () => ({
  prepareScan: () => {},
  sendScan: async (formData: FormData) => {
    if (offline) {
      return {
        message: "Không gửi được ảnh. Kiểm tra mạng rồi thử lại.",
        stop: true,
      };
    }
    const files = formData.getAll("file") as File[];
    requests.push(files.map((file) => file.name));
    // One answer per file; an answer with "stop" is for the whole request.
    const results = [];
    for (const file of files) {
      const one = new FormData();
      one.set("kind", String(formData.get("kind")));
      one.set("file", file);
      const receipts = [];
      for (let i = 0; i < (perPhoto[file.name] ?? 1); i++) {
        const answer = await scanFinanceDocument(one);
        if (answer.stop) return answer;
        receipts.push(answer);
      }
      results.push(receipts);
    }
    return { results };
  },
}));
vi.mock("@/app/(manager)/finance/receipts/actions", () => ({}));
/** The photos that go to Drive, each with the records it was read into. */
const keepPictures = vi.fn();
vi.mock("@/lib/receipts/outbox", async (original) => ({
  ...(await original<typeof import("@/lib/receipts/outbox")>()),
  keepPictures: (files: File[], ...rest: unknown[]) =>
    keepPictures(files.map((one) => one.name).join(" "), ...rest),
}));
vi.mock("@/app/(manager)/finance/actions", () => ({
  saveIncome: (...args: unknown[]) => saveIncome(...args),
  saveExpense: (...args: unknown[]) => saveExpense(...args),
}));

const catalogs: FinanceCatalogs = {
  hiddenIncomeCategories: [],
  incomeCategories: [
    { id: "fb", name: "Nhà hàng" },
    { id: "room", name: "Tiền phòng" },
  ],
  expenseCategories: [{ id: "food", name: "Thực phẩm" }],
  departments: [{ id: "kitchen", name: "Bếp" }],
  paymentMethods: [
    { id: "cash", name: "Tiền mặt", kind: "cash", default_account_id: "a" },
  ],
  accounts: [{ id: "a", name: "Quỹ tiền mặt", kind: "cash" }],
};
const view = {
  rows: [],
  catalogs,
  dishes: [],
  canEdit: true,
  defaultDate: "2026-12-18",
  today: "2026-12-18",
};

// Each file is new, or its result would be remembered between tests.
let clock = 0;
const file = (name: string, type: string) =>
  new File(["x"], name, { type, lastModified: ++clock });
const pdf = (name = "hd.pdf") => file(name, "application/pdf");
const photo = (name: string) => file(name, "image/png");
const pick = (files: File[], label = "Chọn tệp hóa đơn") =>
  fireEvent.change(screen.getByLabelText(label), { target: { files } });
const ok = (values: object) => ({
  ok: true,
  data: { kind: "income", warnings: [], ...values },
});
const income = (amount: number, description: string) =>
  ok({
    date: "2026-12-17",
    amount,
    description,
    category_id: "fb",
    payment_method_id: "cash",
    account_id: "a",
  });

/** The form is loaded on demand, so wait for it. */
const opened = () => screen.findByLabelText("Chọn tệp hóa đơn");
async function openIncome() {
  render(<IncomesView {...view} />);
  fireEvent.click(screen.getByRole("button", { name: "Ghi khoản thu" }));
  await opened();
}
async function openExpense() {
  const { rows, catalogs, canEdit, defaultDate, today } = view;
  render(<ExpensesView {...{ rows, catalogs, canEdit, defaultDate, today }} />);
  fireEvent.click(screen.getByRole("button", { name: "Tạo khoản chi" }));
  await opened();
}
const save = () =>
  fireEvent.click(screen.getByRole("button", { name: /^Ghi khoản thu/ }));

beforeEach(() => {
  vi.restoreAllMocks();
  scanFinanceDocument.mockReset();
  saveIncome.mockReset().mockResolvedValue({ ok: true, message: "Đã ghi." });
  saveExpense.mockReset().mockResolvedValue({ ok: true, message: "Đã ghi." });
  offline = false;
  requests = [];
  perPhoto = {};
  // Not in jsdom.
  URL.createObjectURL = () => `blob:${++clock}`;
  URL.revokeObjectURL = () => {};
});

describe("the photos of saved receipts (FR-F26)", () => {
  const pictures = { ready: true, byRecord: {} };
  beforeEach(() => keepPictures.mockReset());

  it("keeps the photo with every record of its receipt", async () => {
    scanFinanceDocument.mockResolvedValue(income(500_000, "Bàn 5"));
    saveIncome.mockResolvedValue({ ok: true, id: "i1", ids: ["i1", "i2"] });
    render(<IncomesView {...view} pictures={pictures} />);
    fireEvent.click(screen.getByRole("button", { name: "Ghi khoản thu" }));
    await opened();
    pick([photo("ban-5.png")]);
    await waitFor(() =>
      expect(screen.getByLabelText("Số tiền")).toHaveValue("500.000"),
    );
    expect(keepPictures).not.toHaveBeenCalled();
    save();
    await waitFor(() =>
      expect(keepPictures.mock.calls).toEqual([
        ["ban-5.png", "income", ["i1", "i2"]],
      ]),
    );
  });

  it("keeps a photo that could not be read, for what was typed in", async () => {
    scanFinanceDocument.mockResolvedValue({ message: "Không đọc được." });
    saveExpense.mockResolvedValue({ ok: true, id: "e1" });
    const { rows, catalogs, canEdit, defaultDate, today } = view;
    render(
      <ExpensesView
        {...{ rows, catalogs, canEdit, defaultDate, today, pictures }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Tạo khoản chi" }));
    await opened();
    pick([photo("mo.png")]);
    await screen.findByText("Không đọc được.");
    fireEvent.submit(document.querySelector("form")!);
    await waitFor(() =>
      expect(keepPictures.mock.calls).toEqual([["mo.png", "expense", ["e1"]]]),
    );
  });

  it("sends nothing until Drive is connected", async () => {
    scanFinanceDocument.mockResolvedValue(income(500_000, "Bàn 5"));
    saveIncome.mockResolvedValue({ ok: true, id: "i1", message: "Đã ghi." });
    await openIncome();
    pick([photo("ban-5.png")]);
    await waitFor(() =>
      expect(screen.getByLabelText("Số tiền")).toHaveValue("500.000"),
    );
    save();
    await screen.findByText("Đã ghi.");
    expect(keepPictures).not.toHaveBeenCalled();
  });
});

describe("ScanReceipt with one file (FR-F08)", () => {
  it("sends the picked file and fills the form", async () => {
    scanFinanceDocument.mockResolvedValue(
      ok({ amount: 500_000, warnings: ["Ảnh hơi mờ ở phần tổng tiền."] }),
    );
    await openExpense();
    pick([pdf()]);

    await waitFor(() =>
      expect(screen.getByLabelText("Số tiền")).toHaveValue("500.000"),
    );
    const sent = scanFinanceDocument.mock.calls[0][0] as FormData;
    expect(sent.get("kind")).toBe("expense");
    expect((sent.get("file") as File).name).toBe("hd.pdf");
    expect(screen.getByText(/Đã điền từ hóa đơn/)).toBeInTheDocument();
    expect(
      screen.getByText("Ảnh hơi mờ ở phần tổng tiền."),
    ).toBeInTheDocument();
    expect(saveExpense).not.toHaveBeenCalled();
  });

  it("shows the error and leaves the form alone when reading fails", async () => {
    scanFinanceDocument.mockResolvedValue({
      message: "Không đọc được hóa đơn.",
    });
    await openIncome();
    fireEvent.change(screen.getByLabelText("Diễn giải"), {
      target: { value: "Đang gõ" },
    });
    pick([pdf()], "Chụp ảnh hóa đơn");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Không đọc được hóa đơn.",
    );
    expect(screen.getByLabelText("Diễn giải")).toHaveValue("Đang gõ");
  });

  it("says the network failed when the action cannot be reached", async () => {
    offline = true;
    await openIncome();
    pick([pdf()]);
    expect(await screen.findByRole("alert")).toHaveTextContent(/mạng/);
  });

  it("opens the camera from the camera button", async () => {
    await openExpense();
    const camera = screen.getByLabelText("Chụp ảnh hóa đơn");
    expect(camera).toHaveAttribute("capture", "environment");
    const click = vi.spyOn(camera, "click");
    fireEvent.click(screen.getByRole("button", { name: /Chụp hóa đơn/ }));
    expect(click).toHaveBeenCalled();
  });
});

describe("ScanReceipt with several files (FR-F10)", () => {
  it("checks and saves the receipts one by one, then closes", async () => {
    scanFinanceDocument
      .mockResolvedValueOnce(income(100_000, "Một"))
      // No description: the first receipt's must not be carried over.
      .mockResolvedValueOnce(ok({ amount: 200_000, category_id: "fb" }));
    await openIncome();
    pick([pdf("1.pdf"), pdf("2.pdf")]);

    expect(await screen.findByLabelText("Diễn giải")).toHaveValue("Một");
    expect(screen.getByText(/Hóa đơn 1\/2/)).toBeInTheDocument();
    await waitFor(() => expect(scanFinanceDocument).toHaveBeenCalledTimes(2));
    expect(saveIncome).not.toHaveBeenCalled();

    save();
    expect(await screen.findByText(/Hóa đơn 2\/2/)).toBeInTheDocument();
    expect(screen.getByLabelText("Số tiền")).toHaveValue("200.000");
    expect(screen.getByLabelText("Diễn giải")).toHaveValue("");
    fireEvent.change(screen.getByLabelText("Diễn giải"), {
      target: { value: "Hai" },
    });

    save();
    expect(await screen.findByText("Đã lưu 2 hóa đơn.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const sent = saveIncome.mock.calls.map(([data]) => data as FormData);
    expect(sent.map((data) => data.get("description"))).toEqual(["Một", "Hai"]);
  });

  it("reads a failed receipt again, and skips one without saving", async () => {
    scanFinanceDocument
      .mockResolvedValueOnce({ message: "Quá tải." })
      .mockResolvedValueOnce(income(200_000, "Hai"))
      .mockResolvedValueOnce(income(100_000, "Một"));
    await openIncome();
    pick([pdf("1.pdf"), pdf("2.pdf")]);

    expect(await screen.findByRole("alert")).toHaveTextContent("Quá tải.");
    await waitFor(() => expect(scanFinanceDocument).toHaveBeenCalledTimes(2));
    await screen.findByText("Chưa lưu");
    fireEvent.click(screen.getByRole("button", { name: "Đọc lại" }));
    // The other receipt is shown while the first is read again.
    expect(screen.getByLabelText("Diễn giải")).toHaveValue("Hai");
    fireEvent.click(screen.getByRole("button", { name: /Bỏ qua/ }));
    await waitFor(() =>
      expect(screen.getByLabelText("Diễn giải")).toHaveValue("Một"),
    );

    save();
    expect(await screen.findByText("Đã lưu 1 hóa đơn.")).toBeInTheDocument();
    expect(saveIncome).toHaveBeenCalledTimes(1);
  });

  it("stays on a receipt whose save was refused", async () => {
    scanFinanceDocument
      .mockResolvedValueOnce(income(100_000, "Một"))
      .mockResolvedValueOnce(income(200_000, "Hai"));
    saveIncome.mockResolvedValue({ message: "Không lưu được." });
    await openIncome();
    pick([pdf("1.pdf"), pdf("2.pdf")]);
    await screen.findByLabelText("Diễn giải");
    save();
    expect(await screen.findByText("Không lưu được.")).toBeInTheDocument();
    expect(screen.getByLabelText("Diễn giải")).toHaveValue("Một");
  });

  it("takes at most 20 files and asks before dropping unsaved ones", async () => {
    scanFinanceDocument.mockResolvedValue(income(100_000, "Một"));
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await openIncome();
    pick(Array.from({ length: 21 }, (_, i) => pdf(`${i}.pdf`)));
    expect(screen.getByText(/tối đa 20 ảnh;/)).toBeInTheDocument();
    await waitFor(() => expect(scanFinanceDocument).toHaveBeenCalledTimes(20));

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(confirm).toHaveBeenCalledWith(
      expect.stringContaining("20 hóa đơn chưa lưu"),
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    confirm.mockReturnValue(true);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("sends photos three at a time and a PDF alone (FR-F13)", async () => {
    scanFinanceDocument.mockResolvedValue(income(100_000, "Một"));
    await openIncome();
    pick([
      ...["a", "b", "c", "d"].map(photo),
      pdf("e.pdf"),
      photo("f"),
      photo("g"),
    ]);
    await waitFor(() =>
      expect(requests).toEqual([["a", "b", "c"], ["d"], ["e.pdf"], ["f", "g"]]),
    );
  });

  it("stops at a limit and reads the rest together on retry (FR-F13)", async () => {
    scanFinanceDocument.mockResolvedValueOnce({
      message: "Hết lượt.",
      stop: true,
    });
    await openIncome();
    pick(["a", "b", "c", "d"].map(photo));
    expect(await screen.findByRole("alert")).toHaveTextContent("Hết lượt.");
    expect(screen.getAllByText("Không đọc được")).toHaveLength(4);
    expect(requests).toHaveLength(1);

    scanFinanceDocument.mockResolvedValue(income(100_000, "Một"));
    fireEvent.click(screen.getByRole("button", { name: "Đọc lại" }));
    await waitFor(() =>
      expect(requests.slice(1)).toEqual([["a", "b", "c"], ["d"]]),
    );
    expect(await screen.findByLabelText("Diễn giải")).toHaveValue("Một");
  });

  it("uses no request for a file picked twice or read before (FR-F13)", async () => {
    scanFinanceDocument.mockResolvedValue(income(100_000, "Một"));
    const same = photo("a");
    await openIncome();
    pick([same, same, photo("b")]);
    expect(await screen.findByText(/Hóa đơn 1\/2/)).toBeInTheDocument();
    expect(requests).toEqual([["a", "b"]]);

    vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Ghi khoản thu" }));
    pick([same]);
    await waitFor(() =>
      expect(screen.getByLabelText("Diễn giải")).toHaveValue("Một"),
    );
    expect(requests).toHaveLength(1);
  });
});

describe("ScanReceipt with several receipts in one photo (FR-F14)", () => {
  const bill = (number: string, amount: number) =>
    ok({
      document_number: number,
      date: "2026-12-17",
      amount,
      description: `HĐ ${number}`,
      category_id: "fb",
      payment_method_id: "cash",
      account_id: "a",
    });
  const description = () => screen.getByLabelText("Diễn giải");

  it("saves each receipt of the photo as its own income", async () => {
    perPhoto = { "3 bill": 3 };
    scanFinanceDocument
      .mockResolvedValueOnce(bill("170007", 1_750_000))
      .mockResolvedValueOnce(bill("170008", 2_300_000))
      .mockResolvedValueOnce(bill("170011", 539_000));
    await openIncome();
    pick([photo("3 bill")]);

    expect(
      await screen.findByText(/Hóa đơn 1\/3 · HĐ 170007/),
    ).toBeInTheDocument();
    expect(requests).toEqual([["3 bill"]]);
    expect(
      screen.getByRole("list", { name: "Các hóa đơn đã chọn" }).children,
    ).toHaveLength(3);
    expect(saveIncome).not.toHaveBeenCalled();

    for (const number of ["170007", "170008", "170011"]) {
      await waitFor(() => expect(description()).toHaveValue(`HĐ ${number}`));
      save();
    }
    expect(await screen.findByText("Đã lưu 3 hóa đơn.")).toBeInTheDocument();
    const sent = saveIncome.mock.calls.map(([data]) => data as FormData);
    expect(sent.map((data) => data.get("amount"))).toEqual([
      "1750000",
      "2300000",
      "539000",
    ]);
  });

  it("saves each receipt of the photo as its own expense", async () => {
    perPhoto = { chi: 2 };
    const expense = (amount: number, text: string) =>
      ok({
        kind: "expense",
        date: "2026-12-17",
        amount,
        description: text,
        category_id: "food",
        department_id: "kitchen",
        payment_method_id: "cash",
        account_id: "a",
      });
    scanFinanceDocument
      .mockResolvedValueOnce(expense(120_000, "Mua rau"))
      .mockResolvedValueOnce(expense(450_000, "Mua cá"));
    await openExpense();
    pick([photo("chi")]);

    for (const text of ["Mua rau", "Mua cá"]) {
      await waitFor(() =>
        expect(screen.getByLabelText("Nội dung chi")).toHaveValue(text),
      );
      fireEvent.submit(screen.getByLabelText("Nội dung chi").closest("form")!);
    }
    expect(await screen.findByText("Đã lưu 2 hóa đơn.")).toBeInTheDocument();
    const sent = saveExpense.mock.calls.map(([data]) => data as FormData);
    expect(sent.map((data) => data.get("amount"))).toEqual([
      "120000",
      "450000",
    ]);
  });

  it("replaces the values of an earlier single photo", async () => {
    perPhoto = { hai: 2 };
    scanFinanceDocument
      .mockResolvedValueOnce(bill("1", 100_000))
      .mockResolvedValueOnce(bill("2", 200_000))
      .mockResolvedValueOnce(bill("3", 300_000));
    await openIncome();
    pick([photo("một")]);
    await waitFor(() => expect(description()).toHaveValue("HĐ 1"));
    pick([photo("hai")]);
    await waitFor(() => expect(description()).toHaveValue("HĐ 2"));
    expect(screen.getByText(/Hóa đơn 1\/2/)).toBeInTheDocument();
  });

  it("keeps the receipt in the form while a later photo is split", async () => {
    perPhoto = { d: 2 };
    let release: (answer: unknown) => void = () => {};
    scanFinanceDocument
      .mockResolvedValueOnce(bill("1", 100_000))
      .mockResolvedValueOnce(bill("2", 200_000))
      .mockResolvedValueOnce(bill("3", 300_000))
      .mockReturnValueOnce(new Promise((resolve) => (release = resolve)))
      .mockResolvedValueOnce(bill("5", 500_000));
    await openIncome();
    pick(["a", "b", "c", "d"].map(photo));
    await waitFor(() => expect(description()).toHaveValue("HĐ 1"));
    fireEvent.change(description(), { target: { value: "Đang sửa" } });
    await waitFor(() => expect(requests).toHaveLength(2));
    release(bill("4", 400_000));
    expect(await screen.findByText(/Hóa đơn 1\/5/)).toBeInTheDocument();
    expect(description()).toHaveValue("Đang sửa");
  });

  it("shows an unreadable receipt without reading the photo again", async () => {
    perPhoto = { p: 2 };
    scanFinanceDocument
      .mockResolvedValueOnce({ message: "Mờ quá." })
      .mockResolvedValueOnce(bill("2", 200_000));
    await openIncome();
    pick([photo("p")]);
    expect(await screen.findByRole("alert")).toHaveTextContent("Mờ quá.");
    expect(screen.getByText(/chụp riêng hóa đơn đó/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Đọc lại" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Bỏ qua/ }));
    await waitFor(() => expect(description()).toHaveValue("HĐ 2"));
  });

  it("uses no request when the same photo is picked again", async () => {
    perPhoto = { p: 2 };
    scanFinanceDocument
      .mockResolvedValueOnce(bill("1", 100_000))
      .mockResolvedValueOnce(bill("2", 200_000));
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const same = photo("p");
    await openIncome();
    pick([same]);
    await screen.findByText(/Hóa đơn 1\/2/);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Ghi khoản thu" }));
    pick([same]);
    expect(await screen.findByText(/Hóa đơn 1\/2/)).toBeInTheDocument();
    expect(requests).toHaveLength(1);
  });
});

describe("ScanReceipt with a day on several pages (FR-F22)", () => {
  /** A page of the purchase book, as the server answers it. */
  const page = (
    prices: number[],
    book: { date?: string; next_date?: string; total?: number } = {},
  ) => {
    const items = prices.map((unit_price) => ({
      name: `Món ${unit_price}`,
      quantity: 1,
      unit: "kg",
      unit_price,
    }));
    const { total, ...dates } = book;
    return ok({
      kind: "expense",
      date: book.date ?? "2026-12-18",
      amount: total ?? prices.reduce((a, b) => a + b, 0),
      description: `Trang ${prices[0]}`,
      category_id: "food",
      department_id: "kitchen",
      payment_method_id: "cash",
      account_id: "a",
      items,
      book: {
        undated: !book.date,
        ...dates,
        sheets: [
          {
            lines: items.map((i) => ({ name: i.name, amount: i.unit_price })),
            total,
          },
        ],
      },
    });
  };
  const note = () => screen.getByLabelText("Nội dung chi");
  const submit = () => fireEvent.submit(note().closest("form")!);
  const sent = (call = 0) => saveExpense.mock.calls[call][0] as FormData;
  const items = (call = 0) =>
    JSON.parse(String(sent(call).get("items"))) as Array<{
      name: string;
      unit_price: number;
    }>;
  const total = (call = 0) =>
    items(call).reduce((sum, item) => sum + item.unit_price, 0);

  it("saves two photos with one date as one expense", async () => {
    scanFinanceDocument
      .mockResolvedValueOnce(page([100_000, 200_000], { date: "2026-12-08" }))
      .mockResolvedValueOnce(page([50_000], { total: 350_000 }));
    await openExpense();
    pick([photo("1"), photo("2")]);

    expect(await screen.findByText(/Đã gộp 2 phần/)).toBeInTheDocument();
    expect(screen.getByLabelText("Ngày chi")).toHaveValue("2026-12-08");
    expect(screen.getAllByRole("img", { name: /^Trang/ })).toHaveLength(2);
    submit();
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(saveExpense).toHaveBeenCalledTimes(1);
    expect(total()).toBe(350_000);
    expect(sent().get("expense_date")).toBe("2026-12-08");
    expect(items().map(({ name }) => name)).toEqual([
      "Món 100000",
      "Món 200000",
      "Món 50000",
    ]);
  });

  it("waits for a page in a later request before filling the form", async () => {
    let release: (answer: unknown) => void = () => {};
    scanFinanceDocument
      .mockResolvedValueOnce(page([1_000], { date: "2026-12-08" }))
      .mockResolvedValueOnce(page([2_000]))
      .mockResolvedValueOnce(page([3_000]))
      .mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    await openExpense();
    pick(["1", "2", "3", "4"].map(photo));
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(screen.queryByLabelText("Nội dung chi")).not.toBeInTheDocument();
    release(page([4_000], { total: 10_000 }));
    expect(await screen.findByText(/Đã gộp 4 phần/)).toBeInTheDocument();
    submit();
    await waitFor(() => expect(saveExpense).toHaveBeenCalledTimes(1));
    expect(total()).toBe(10_000);
  });

  it("adds a page photographed afterwards and keeps the corrections", async () => {
    scanFinanceDocument
      .mockResolvedValueOnce(page([100_000], { date: "2026-12-08" }))
      .mockResolvedValueOnce(page([50_000]));
    await openExpense();
    pick([photo("1")], "Chụp ảnh hóa đơn");
    await waitFor(() => expect(note()).toHaveValue("Trang 100000"));
    fireEvent.change(note(), { target: { value: "Đi chợ" } });
    pick([photo("2")], "Chụp ảnh hóa đơn");

    expect(await screen.findByText(/Đã gộp 2 phần/)).toBeInTheDocument();
    expect(note()).toHaveValue("Đi chợ");
    submit();
    await waitFor(() => expect(saveExpense).toHaveBeenCalledTimes(1));
    expect(total()).toBe(150_000);
    expect(sent().get("expense_date")).toBe("2026-12-08");
  });

  it("does not add a page to an expense that may be saved already", async () => {
    let saved: (state: unknown) => void = () => {};
    saveExpense.mockReturnValueOnce(
      new Promise((resolve) => (saved = resolve)),
    );
    scanFinanceDocument
      .mockResolvedValueOnce(page([100_000], { date: "2026-12-08" }))
      .mockResolvedValueOnce(page([50_000]));
    await openExpense();
    pick([photo("1")]);
    await waitFor(() => expect(note()).toHaveValue("Trang 100000"));
    submit();
    await screen.findByText("Đang lưu...");
    pick([photo("2")]);
    await screen.findByText(/Hóa đơn 1\/2/);
    await waitFor(() => expect(requests).toHaveLength(2));
    saved({ ok: true, message: "Đã ghi." });

    await waitFor(() => expect(note()).toHaveValue("Trang 50000"));
    expect(screen.getByText(/đã được xử lý riêng/)).toBeInTheDocument();
    submit();
    expect(await screen.findByText("Đã lưu 2 hóa đơn.")).toBeInTheDocument();
    expect(total(0)).toBe(100_000);
    expect(total(1)).toBe(50_000);
    expect(sent(1).get("expense_date")).toBe("2026-12-08");
  });

  it("asks about a page that failed before the day can be saved", async () => {
    scanFinanceDocument
      .mockResolvedValueOnce(page([100_000], { date: "2026-12-08" }))
      .mockResolvedValueOnce({ message: "Quá tải." })
      .mockResolvedValueOnce(page([50_000]));
    await openExpense();
    pick([photo("1"), photo("2")]);
    expect(await screen.findByRole("alert")).toHaveTextContent("Quá tải.");
    fireEvent.click(screen.getByRole("button", { name: "Đọc lại" }));
    expect(await screen.findByText(/Đã gộp 2 phần/)).toBeInTheDocument();
  });

  it("goes on with the day when the failed page is skipped", async () => {
    scanFinanceDocument
      .mockResolvedValueOnce(page([100_000], { date: "2026-12-08" }))
      .mockResolvedValueOnce({ message: "Quá tải." });
    await openExpense();
    pick([photo("1"), photo("2")]);
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: /Bỏ qua/ }));
    await waitFor(() => expect(note()).toHaveValue("Trang 100000"));
  });

  it("takes the pages apart again when the manager says so", async () => {
    scanFinanceDocument
      .mockResolvedValueOnce(page([100_000], { date: "2026-12-08" }))
      .mockResolvedValueOnce(page([50_000]));
    await openExpense();
    pick([photo("1"), photo("2")]);
    fireEvent.click(
      await screen.findByRole("button", { name: "Tách lại từng trang" }),
    );
    for (const text of ["Trang 100000", "Trang 50000"]) {
      await waitFor(() => expect(note()).toHaveValue(text));
      submit();
    }
    expect(await screen.findByText("Đã lưu 2 hóa đơn.")).toBeInTheDocument();
    expect([total(0), total(1)]).toEqual([100_000, 50_000]);
  });

  it("keeps the corrections when the same photo is picked again", async () => {
    scanFinanceDocument.mockResolvedValueOnce(
      page([100_000], { date: "2026-12-08" }),
    );
    await openExpense();
    const same = photo("1");
    pick([same]);
    await waitFor(() => expect(note()).toHaveValue("Trang 100000"));
    fireEvent.change(note(), { target: { value: "Đi chợ" } });
    pick([same]);
    await waitFor(() => expect(note()).toHaveValue("Đi chợ"));
    expect(requests).toHaveLength(1);
  });
});
