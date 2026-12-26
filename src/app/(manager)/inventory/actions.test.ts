import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  deleteEntry,
  importItems,
  postDocument,
  saveCatalogEntry,
  saveItem,
  saveSaleRules,
  saveSupplier,
  setInUse,
  voidDocument,
} from "@/app/(manager)/inventory/actions";
import { FINANCE_TAG, INVENTORY_TAG } from "@/lib/cache";
import { INVENTORY_NO_PERMISSION } from "@/lib/inventory/errors";
import {
  argOf,
  fakeClient,
  fakeQuery,
  type FakeClient,
} from "@/test/fake-supabase";
import { BEER, MAIN, uuid } from "@/test/inventory-fixtures";

let server: FakeClient;
vi.mock("@/lib/supabase/server", () => ({ createClient: () => server }));
vi.mock("server-only", () => ({}));
const updateTag = vi.fn();
vi.mock("next/cache", () => ({ updateTag: (tag: string) => updateTag(tag) }));

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}
const ITEM = { name: "Bia Huda", base_unit: "lon", category_id: uuid(11) };
const DOCUMENT = form({
  document: JSON.stringify({
    id: uuid(99),
    type: "receipt",
    doc_date: "2026-01-02",
    warehouse_id: MAIN,
    reason: "purchase",
    lines: [{ item_id: BEER.id, unit: "lon", quantity: "5", amount: 50_000 }],
  }),
});
const called = () =>
  (server.rpc.mock.calls as unknown as Array<[string]>).map(([name]) => name);

beforeEach(() => {
  server = fakeClient({ isManager: true });
  updateTag.mockClear();
});

it("lets only managers write", async () => {
  server = fakeClient({ isManager: false });
  for (const state of [
    await saveItem(form(ITEM)),
    await saveSupplier(form({ name: "Hải Âu" })),
    await saveCatalogEntry("warehouses", { name: "Kho", is_active: true }),
    await postDocument(DOCUMENT),
    await voidDocument(uuid(31), "nhầm", true),
    await deleteEntry("items", BEER.id),
    await setInUse("items", BEER.id, false),
    await importItems([{ ...BEER }]),
    await saveSaleRules({ links: [], warehouse_id: MAIN, from: "2026-01-01" }),
  ]) {
    expect(state).toEqual({ message: INVENTORY_NO_PERMISSION });
  }
  expect(server.from).not.toHaveBeenCalled();
  expect(new Set(called())).toEqual(new Set(["is_manager"]));
});

describe("catalogues", () => {
  const save = (result: object, values = {}) => {
    const query = fakeQuery(result);
    server = fakeClient({ isManager: true, queries: [query] });
    return { query, state: saveItem(form({ ...ITEM, ...values })) };
  };

  it("adds an item with the id that its form chose", async () => {
    const { query, state } = save(
      { data: [{ id: uuid(5) }] },
      { request_id: uuid(5) },
    );
    expect(await state).toMatchObject({ ok: true, id: uuid(5) });
    expect(argOf(query, "insert")).toMatchObject({ id: uuid(5) });
    expect(updateTag).toHaveBeenCalledWith(INVENTORY_TAG);
  });

  it("takes a repeated save for the first one", async () => {
    const { state } = save(
      { error: { code: "23505", message: 'violates "items_pkey"' } },
      { request_id: uuid(5) },
    );
    expect(await state).toMatchObject({ ok: true, id: uuid(5) });
  });

  it("says in words that a name is taken", async () => {
    const { state } = save({
      error: { code: "23505", message: 'violates "items_name_key"' },
    });
    expect(await state).toEqual({ message: "Đã có mặt hàng cùng tên." });
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("says when an entry is in use instead of deleting it", async () => {
    const error = { code: "23503", message: "violates foreign key" };
    server = fakeClient({ isManager: true, queries: [fakeQuery({ error })] });
    expect(await deleteEntry("items", BEER.id)).toMatchObject({ inUse: true });
    const query = fakeQuery({ data: [{ id: BEER.id }] });
    server = fakeClient({ isManager: true, queries: [query] });
    expect(await deleteEntry("items", BEER.id)).toMatchObject({ ok: true });
    expect(argOf(query, "eq")).toBe("id");
    expect(updateTag).toHaveBeenCalledWith(INVENTORY_TAG);
  });

  it("adds the items of a file together, and only once", async () => {
    const item = {
      ...BEER,
      id: uuid(7),
      units: [{ name: "thùng", factor: 24 }],
    };
    const query = fakeQuery();
    server = fakeClient({ isManager: true, queries: [query] });
    expect(await importItems([item])).toMatchObject({ ok: true });
    expect(argOf(query, "insert")).toEqual([
      expect.objectContaining({ id: uuid(7), units: item.units }),
    ]);
    const error = { code: "23505", message: 'violates "items_pkey"' };
    server = fakeClient({ isManager: true, queries: [fakeQuery({ error })] });
    expect(await importItems([item])).toMatchObject({ ok: true });
    expect(await importItems([{ ...item, base_unit: "" }])).toEqual({
      message: '"Bia Huda": Nhập đơn vị, ví dụ: lon, kg.',
    });
  });

  it("writes to no other table than its lists", async () => {
    const state = await saveCatalogEntry("profiles" as never, {
      name: "x",
      is_active: true,
    });
    expect(state?.ok).toBeUndefined();
    await deleteEntry("profiles" as never, uuid(1));
    await setInUse("profiles" as never, uuid(1), false);
    expect(server.from).not.toHaveBeenCalled();
  });
});

describe("documents", () => {
  const post = (result: object) => {
    server = fakeClient({
      isManager: true,
      rpc: { post_stock_document: result },
    });
    return postDocument(DOCUMENT);
  };

  it("refreshes the finance screens only when an expense was written", async () => {
    const saved = { id: uuid(99), number: "NK-2601-0001" };
    const plain = await post({ data: { ...saved, expense_number: null } });
    expect(plain?.message).toBe("Đã ghi phiếu nhập NK-2601-0001.");
    expect(updateTag.mock.calls).toEqual([[INVENTORY_TAG]]);
    // Its date is not of this month: the list on screen does not show it (FR-F27).
    expect(plain?.elsewhere).toBe(
      "Ngày 02/01/2026: xem ở danh sách tháng 1/2026.",
    );

    const both = await post({
      data: { ...saved, expense_number: "PC-2601-0002" },
    });
    expect(both?.message).toMatch(/và khoản chi PC-2601-0002/);
    expect(updateTag).toHaveBeenCalledWith(FINANCE_TAG);
  });

  it("does not call the database with a form that is not complete", async () => {
    const state = await postDocument(form({ document: "{}" }));
    expect(state?.message).toMatch(/Biểu mẫu bị lỗi/);
    expect(called()).not.toContain("post_stock_document");
  });

  it("passes on why the database refused, and shows the stock of now", async () => {
    const error = { code: "P0001", message: "Không đủ hàng: ..." };
    expect(await post({ error })).toEqual({ message: error.message });
    expect(updateTag).toHaveBeenCalledWith(INVENTORY_TAG);
  });

  it("refreshes the finance screens after an edit", async () => {
    server = fakeClient({
      isManager: true,
      rpc: {
        post_stock_document: {
          data: { id: uuid(99), number: "NK-2", expense_number: null },
        },
      },
    });
    const sent = JSON.parse(String(DOCUMENT.get("document")));
    const document = JSON.stringify({ ...sent, replaces: uuid(31) });
    expect((await postDocument(form({ document })))?.message).toBe(
      "Đã sửa, thay bằng phiếu nhập NK-2.",
    );
    expect(updateTag).toHaveBeenCalledWith(FINANCE_TAG);
  });

  it("deletes with or without a reason", async () => {
    await voidDocument(uuid(31), "  ", false);
    expect(server.rpc).toHaveBeenLastCalledWith(
      "void_stock_document",
      expect.objectContaining({ p_reason: "Không ghi lý do" }),
    );
    expect(await voidDocument(uuid(31), "nhập nhầm", false)).toMatchObject({
      ok: true,
    });
    expect(server.rpc).toHaveBeenLastCalledWith("void_stock_document", {
      p_id: uuid(31),
      p_reason: "nhập nhầm",
      p_delete_expense: false,
    });
  });
});

describe("what sold goods take from the stock (FR-I15)", () => {
  const link = {
    key: "made up",
    name: "Tiger",
    unit: "Két",
    item_id: BEER.id,
    quantity: 24,
  };
  const rules = { links: [link], warehouse_id: MAIN, from: "2026-01-01" };

  it("saves the settings and the choices, with a key of its own", async () => {
    const settings = fakeQuery({ data: [{ id: 1 }] });
    const links = fakeQuery();
    server = fakeClient({ isManager: true, queries: [settings, links] });
    expect((await saveSaleRules(rules)).ok).toBe(true);
    expect(argOf(settings, "update")).toEqual({
      sale_warehouse_id: MAIN,
      sale_stock_from: "2026-01-01",
    });
    expect(links.calls).toEqual([
      ["upsert", [{ ...link, key: "tiger\nkét" }], { onConflict: "key" }],
    ]);
    expect(updateTag).toHaveBeenCalledWith(INVENTORY_TAG);
  });

  it("refuses what makes no sense without touching the database", async () => {
    for (const wrong of [
      { ...rules, warehouse_id: "kho" },
      { ...rules, from: "hôm qua" },
      { ...rules, links: [{ ...link, quantity: -1 }] },
    ]) {
      const state = await saveSaleRules(wrong);
      expect(state.ok).toBeUndefined();
      expect(state.message).toBeTruthy();
    }
    expect(server.from).not.toHaveBeenCalled();
  });
});
