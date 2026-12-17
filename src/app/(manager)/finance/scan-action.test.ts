import { beforeEach, describe, expect, it, vi } from "vitest";

import { scanFinanceDocument } from "@/app/(manager)/finance/scan-action";
import { NO_PERMISSION } from "@/lib/finance/errors";
import { fakeClient, fakeQuery, type FakeClient } from "@/test/fake-supabase";

let server: FakeClient;
vi.mock("@/lib/supabase/server", () => ({ createClient: () => server }));
vi.mock("server-only", () => ({}));

const readReceipt = vi.fn();
vi.mock("@/lib/finance/scan-reader", () => ({
  readReceipt: (...args: unknown[]) => readReceipt(...args),
}));

/** The six catalogue reads loadCatalogs makes, in order. */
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
    fakeQuery({ data: { approval_threshold: 5_000_000 } }),
  ];
}

function form(file: File | null, kind = "expense") {
  const data = new FormData();
  data.set("kind", kind);
  if (file) data.set("file", file);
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
  readReceipt.mockReset();
});

describe("scanFinanceDocument (FR-F08)", () => {
  it("refuses a non-manager before reading the file", async () => {
    server = fakeClient({ isManager: false });
    expect(await scanFinanceDocument(form(photo()))).toEqual({
      message: NO_PERMISSION,
    });
    expect(readReceipt).not.toHaveBeenCalled();
  });

  it("checks the kind, the file, its type and its size", async () => {
    expect(
      (await scanFinanceDocument(form(photo(), "transfer"))).message,
    ).toMatch(/loại chứng từ/);
    expect((await scanFinanceDocument(form(null))).message).toMatch(/Chọn/);
    expect(
      (await scanFinanceDocument(form(photo("image/jpeg", 0)))).message,
    ).toMatch(/Chọn/);
    expect(
      (await scanFinanceDocument(form(photo("text/html")))).message,
    ).toMatch(/Chỉ nhận/);
    expect(
      (await scanFinanceDocument(form(photo("image/png", 4 * 1024 * 1024 + 1))))
        .message,
    ).toMatch(/quá lớn/);
    expect(readReceipt).not.toHaveBeenCalled();
  });

  it("returns form values read from the photo, without saving anything", async () => {
    readReceipt.mockResolvedValue({ data: answer });
    const state = await scanFinanceDocument(form(photo()));

    expect(state).toEqual({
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
    });
    const call = readReceipt.mock.calls[0][0];
    expect(call.kind).toBe("expense");
    expect(call.mediaType).toBe("image/jpeg");
    expect(typeof call.base64).toBe("string");
    expect(call.catalogs.expenseCategories).toEqual([
      { id: "ec-1", name: "Thực phẩm" },
    ]);
    // Only the six catalogue reads: no insert or update.
    expect(server.from).toHaveBeenCalledTimes(6);
  });

  it("accepts a PDF e-invoice", async () => {
    readReceipt.mockResolvedValue({ data: answer });
    const state = await scanFinanceDocument(
      form(
        new File(["%PDF-1.7"], "hd.pdf", { type: "application/pdf" }),
        "income",
      ),
    );
    expect(state.ok).toBe(true);
    expect(readReceipt.mock.calls[0][0].mediaType).toBe("application/pdf");
  });

  it("passes on the reader's error (e.g. no API key)", async () => {
    readReceipt.mockResolvedValue({ error: "chưa được cấu hình" });
    expect(await scanFinanceDocument(form(photo()))).toEqual({
      message: "chưa được cấu hình",
    });
  });

  it("says so when the picture is not a receipt", async () => {
    readReceipt.mockResolvedValue({ data: { ...answer, readable: false } });
    expect((await scanFinanceDocument(form(photo()))).message).toMatch(
      /Không đọc được/,
    );
  });

  it("reports a catalogue read error instead of calling the model", async () => {
    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ data: null, error: { message: "boom" } })],
    });
    const state = await scanFinanceDocument(form(photo()));
    expect(state.message).toMatch(/boom/);
    expect(readReceipt).not.toHaveBeenCalled();
  });
});
