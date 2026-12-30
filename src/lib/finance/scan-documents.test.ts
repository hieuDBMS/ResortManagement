import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  scanFinanceDocuments,
  scanFromDrive,
} from "@/lib/finance/scan-documents";
import { NO_PERMISSION } from "@/lib/finance/errors";
import { fakeClient, fakeQuery, type FakeClient } from "@/test/fake-supabase";

let server: FakeClient;
vi.mock("@/lib/supabase/server", () => ({ createClient: () => server }));
vi.mock("server-only", () => ({}));

const readReceipts = vi.fn();
const takeScans = vi.fn();
vi.mock("@/lib/finance/scan-drive", () => ({
  takeScans: (...args: unknown[]) => takeScans(...args),
}));
const uprightFiles = vi.fn(async (files: unknown[]) => files);
vi.mock("@/lib/finance/scan-upright", () => ({
  uprightFiles: (files: unknown[]) => uprightFiles(files),
}));
vi.mock("@/lib/finance/scan-reader", () => ({
  readReceipts: (...args: unknown[]) => readReceipts(...args),
}));

/** The five catalogue reads loadCatalogs makes, in order. */
function catalogQueries() {
  return [
    fakeQuery({ data: [{ id: "ic-1", name: "Nhà hàng" }] }),
    fakeQuery({ data: [{ id: "ec-1", name: "Thực phẩm" }] }),
    fakeQuery({ data: [{ id: "d-1", name: "Nhà hàng" }] }),
    fakeQuery({
      data: [
        {
          id: "pm-1",
          name: "Tiền mặt",
          kind: "cash",
          default_account_id: "a-1",
        },
      ],
    }),
    fakeQuery({ data: [{ id: "a-1", name: "Quỹ tiền mặt", kind: "cash" }] }),
  ];
}

function form(file: File | File[] | null, kind = "expense") {
  const data = new FormData();
  data.set("kind", kind);
  for (const one of file ? [file].flat() : []) data.append("file", one);
  return data;
}

const photo = (type = "image/jpeg", size = 1000) =>
  new File([new Uint8Array(size)], "hoa-don.jpg", { type });

const answer = {
  readable: true,
  document_date: "2026-12-10",
  seller_name: "Chợ Đầm",
  buyer_name: "",
  document_number: "",
  total_amount: 1_200_000,
  summary: "Mua rau củ",
  category: "Thực phẩm",
  department: "Nhà hàng",
  payment_method: "Tiền mặt",
  lines: [],
  warnings: [],
};

beforeEach(() => {
  server = fakeClient({ isManager: true, queries: catalogQueries() });
  readReceipts.mockReset();
});

describe("scanFinanceDocuments (FR-F08)", () => {
  it("refuses a non-manager before reading the file", async () => {
    server = fakeClient({ isManager: false });
    expect(await scanFinanceDocuments(form(photo()))).toEqual({
      message: NO_PERMISSION,
      stop: true,
    });
    expect(readReceipts).not.toHaveBeenCalled();
  });

  it("checks the kind, the file, its type and its size", async () => {
    expect(
      (await scanFinanceDocuments(form(photo(), "transfer"))).message,
    ).toMatch(/loại chứng từ/);
    expect((await scanFinanceDocuments(form(null))).message).toMatch(/Gửi/);
    const four = [photo(), photo(), photo(), photo()];
    expect((await scanFinanceDocuments(form(four))).message).toMatch(/Gửi/);
    expect(
      (await scanFinanceDocuments(form(photo("image/jpeg", 0)))).results?.[0][0]
        .message,
    ).toMatch(/Chọn/);
    expect(
      (await scanFinanceDocuments(form(photo("text/html")))).results?.[0][0]
        .message,
    ).toMatch(/Chỉ nhận/);
    expect(
      (
        await scanFinanceDocuments(
          form(photo("image/png", 4 * 1024 * 1024 + 1)),
        )
      ).results?.[0][0].message,
    ).toMatch(/quá lớn/);
    expect(readReceipts).not.toHaveBeenCalled();
  });

  it.each(["expense", "income"])(
    "turns a sideways photo of an %s upright before it is read (FR-F19)",
    async (kind) => {
      const turned = { mediaType: "image/jpeg", base64: "upright" };
      uprightFiles.mockResolvedValueOnce([turned]);
      readReceipts.mockResolvedValue({ data: [[answer]] });
      await scanFinanceDocuments(form(photo(), kind));
      // It was being read as it was meanwhile (FR-F28): that reading does not count.
      const [asItWas, upright] = readReceipts.mock.calls;
      expect(asItWas[0].signal.aborted).toBe(true);
      expect(upright[0].files).toEqual([turned]);
      expect(readReceipts).toHaveBeenCalledTimes(2);
    },
  );

  it("does not wait for the direction of an upright photo (FR-F28)", async () => {
    readReceipts.mockResolvedValue({ data: [[answer]] });
    let direction: (files: unknown[]) => void = () => {};
    uprightFiles.mockImplementationOnce(
      (files) => new Promise((resolve) => (direction = () => resolve(files))),
    );
    const state = scanFinanceDocuments(form(photo()));
    await vi.waitFor(() => expect(readReceipts).toHaveBeenCalledTimes(1));
    direction([]);
    expect((await state).results?.[0][0].ok).toBe(true);
    expect(readReceipts).toHaveBeenCalledTimes(1);
    expect(readReceipts.mock.calls[0][0].signal.aborted).toBe(false);
  });

  it("tells what two readings differ in (FR-F28)", async () => {
    readReceipts.mockResolvedValue({
      data: [[answer]],
      second: [[{ ...answer, total_amount: 1_260_000 }]],
    });
    const { results } = await scanFinanceDocuments(form(photo()));
    expect(results?.[0][0].data).toMatchObject({ amount: 1_200_000 });
    expect(results?.[0][0].data?.warnings[0]).toMatch(
      /1\.200\.000.+1\.260\.000/,
    );
  });

  it("reads photos that lie on Drive the same way (FR-F28)", async () => {
    readReceipts.mockResolvedValue({ data: [[answer]] });
    const sent = [{ id: "s-1", type: "image/jpeg" }];
    takeScans.mockResolvedValueOnce([photo()]);
    const state = await scanFromDrive("expense", "resort", sent);
    expect(state?.results?.[0][0].data?.amount).toBe(1_200_000);
    expect(takeScans).toHaveBeenCalledWith(sent);

    server = fakeClient({ isManager: true, queries: catalogQueries() });
    takeScans.mockResolvedValueOnce(null);
    expect(await scanFromDrive("expense", "resort", sent)).toBeNull();

    takeScans.mockClear();
    server = fakeClient({ isManager: false });
    expect(await scanFromDrive("expense", "resort", sent)).toEqual({
      message: NO_PERMISSION,
      stop: true,
    });
    expect(takeScans).not.toHaveBeenCalled();
  });

  it("returns form values read from the photo, without saving anything", async () => {
    readReceipts.mockResolvedValue({ data: [[answer]] });
    const state = await scanFinanceDocuments(form(photo()));

    expect(state.results?.[0]).toEqual([
      {
        ok: true,
        data: expect.objectContaining({
          kind: "expense",
          date: "2026-12-10",
          amount: 1_200_000,
          category_id: "ec-1",
          department_id: "d-1",
          payment_method_id: "pm-1",
          account_id: "a-1",
          supplier_name: "Chợ Đầm",
        }),
      },
    ]);
    const call = readReceipts.mock.calls[0][0];
    expect(call.kind).toBe("expense");
    expect(call.files[0].mediaType).toBe("image/jpeg");
    expect(typeof call.files[0].base64).toBe("string");
    expect(call.catalogs.expenseCategories).toEqual([
      { id: "ec-1", name: "Thực phẩm" },
    ]);
    // Only the six catalogue reads: no insert or update.
    expect(server.from).toHaveBeenCalledTimes(5);
  });

  it("chooses only from the book of the form that asks (FR-F29)", async () => {
    const booksOf = async (send: () => Promise<unknown>) => {
      const queries = catalogQueries();
      server = fakeClient({ isManager: true, queries });
      readReceipts.mockResolvedValue({ data: [[answer]] });
      await send();
      const asked = queries.flatMap(({ calls }) =>
        calls.filter((call) => call[1] === "book").map((call) => call[2]),
      );
      return [...new Set(asked)];
    };
    const sent = form(photo(), "income");
    sent.set("book", "fish");
    expect(await booksOf(() => scanFinanceDocuments(sent))).toEqual(["fish"]);
    takeScans.mockResolvedValue([photo()]);
    expect(
      await booksOf(() =>
        scanFromDrive("income", "fish", [{ id: "s", type: "image/jpeg" }]),
      ),
    ).toEqual(["fish"]);
    // What a page from before the update sends says no book.
    expect(
      await booksOf(() => scanFinanceDocuments(form(photo(), "income"))),
    ).toEqual(["resort"]);
  });

  it("accepts a PDF e-invoice", async () => {
    readReceipts.mockResolvedValue({ data: [[answer]] });
    const state = await scanFinanceDocuments(
      form(
        new File(["%PDF-1.7"], "hd.pdf", { type: "application/pdf" }),
        "income",
      ),
    );
    expect(state.results?.[0][0].ok).toBe(true);
    expect(readReceipts.mock.calls[0][0].files[0].mediaType).toBe(
      "application/pdf",
    );
  });

  it("passes on the reader's error (e.g. no API key)", async () => {
    readReceipts.mockResolvedValue({ error: "chưa được cấu hình", stop: true });
    expect(await scanFinanceDocuments(form(photo()))).toEqual({
      message: "chưa được cấu hình",
      stop: true,
    });
  });

  it("says so when the picture is not a receipt", async () => {
    readReceipts.mockResolvedValue({
      data: [[{ ...answer, readable: false }]],
    });
    expect(
      (await scanFinanceDocuments(form(photo()))).results?.[0][0].message,
    ).toMatch(/Không đọc được/);
  });

  it("reads several photos with one request, leaving out bad files (FR-F13)", async () => {
    readReceipts.mockResolvedValue({
      data: [[answer], [{ ...answer, total_amount: 5_000 }]],
    });
    const { results } = await scanFinanceDocuments(
      form([photo(), photo("text/html"), photo()]),
    );
    expect(readReceipts).toHaveBeenCalledTimes(1);
    expect(readReceipts.mock.calls[0][0].files).toHaveLength(2);
    expect(results?.map(([r]) => r.data?.amount)).toEqual([
      1_200_000,
      undefined,
      5_000,
    ]);
    expect(results?.[1][0].message).toMatch(/Chỉ nhận/);
  });

  it.each(["income", "expense"])(
    "returns every receipt of one photo for an %s (FR-F14)",
    async (kind) => {
      readReceipts.mockResolvedValue({
        data: [
          [
            { ...answer, document_number: "170007" },
            { ...answer, document_number: "170008", total_amount: 5_000 },
            { ...answer, readable: false },
          ],
        ],
      });
      const { results } = await scanFinanceDocuments(form(photo(), kind));
      expect(results).toHaveLength(1);
      expect(
        results?.[0].map((r) => [r.data?.document_number, r.data?.amount]),
      ).toEqual([
        ["170007", 1_200_000],
        ["170008", 5_000],
        [undefined, undefined],
      ]);
      // The unreadable one is reported, not dropped.
      expect(results?.[0][2].message).toMatch(/Không đọc được/);
    },
  );

  it("leaves out the dates of a neighbouring page (FR-F22)", async () => {
    const page = {
      ...answer,
      book: true,
      date_place: "right_of_items",
      total_note: "",
      document_date: "9/12/2026",
      lines: ["Rau|1|kg|25000|25000"],
    };
    const edge = { ...page, document_date: "10/12/2026", lines: [] };
    readReceipts.mockResolvedValue({ data: [[page, edge]] });
    const { results } = await scanFinanceDocuments(form(photo()));
    expect(results?.[0]).toHaveLength(1);
    expect(results?.[0][0].data).toMatchObject({
      amount: 25_000,
      book: { undated: true, next_date: "2026-12-09" },
    });
    // A blurred page is reported, never dropped.
    server = fakeClient({ isManager: true, queries: catalogQueries() });
    const blurred = { ...edge, date_place: "none", readable: false };
    readReceipts.mockResolvedValue({ data: [[page, blurred]] });
    expect(
      (await scanFinanceDocuments(form(photo()))).results?.[0],
    ).toHaveLength(2);
  });

  it("gives one error for a photo with nothing readable (FR-F14)", async () => {
    const bad = { ...answer, readable: false };
    for (const receipts of [[], [bad, bad]]) {
      server = fakeClient({ isManager: true, queries: catalogQueries() });
      readReceipts.mockResolvedValue({ data: [receipts] });
      const { results } = await scanFinanceDocuments(form(photo()));
      expect(results?.[0]).toHaveLength(1);
      expect(results?.[0][0].message).toMatch(/Không đọc được/);
    }
  });

  it("reads one by one when the shared answer is unusable, until a limit", async () => {
    readReceipts
      .mockResolvedValueOnce({ error: "hỏng", stop: false })
      .mockResolvedValueOnce({ data: [[answer]] })
      .mockResolvedValueOnce({ error: "hết lượt", stop: true });
    const { results } = await scanFinanceDocuments(
      form([photo(), photo(), photo()]),
    );
    expect(readReceipts).toHaveBeenCalledTimes(3);
    expect(results?.map(([r]) => r.ok ?? r.message)).toEqual([
      true,
      "hết lượt",
      "hết lượt",
    ]);
  });

  it("reports a catalogue read error instead of calling the model", async () => {
    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ data: null, error: { message: "boom" } })],
    });
    const state = await scanFinanceDocuments(form(photo()));
    expect(state.message).toMatch(/boom/);
    expect(readReceipts).not.toHaveBeenCalled();
  });
});
