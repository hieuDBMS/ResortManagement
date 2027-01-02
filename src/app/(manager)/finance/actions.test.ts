import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  deleteExpenses,
  deleteIncomes,
  moveExpenses,
  saveExpense,
  saveIncome,
  saveIncomeSource,
  settleMonth,
  takeStock,
} from "@/app/(manager)/finance/actions";
import { NO_PERMISSION } from "@/lib/finance/errors";
import {
  argOf,
  fakeClient,
  fakeQuery,
  type FakeClient,
} from "@/test/fake-supabase";

let server: FakeClient;

vi.mock("@/lib/supabase/server", () => ({ createClient: () => server }));
vi.mock("server-only", () => ({}));
const updateTag = vi.fn();
vi.mock("next/cache", () => ({
  updateTag: (...a: unknown[]) => updateTag(...a),
}));

const takeSoldGoods = vi.fn();
vi.mock("@/lib/inventory/sale-sync", () => ({
  takeSoldGoods: (...a: unknown[]) => takeSoldGoods(...a),
}));
const picturesOf = vi.fn();
const dropUnused = vi.fn();
vi.mock("@/lib/receipts/store", () => ({
  picturesOf: (...a: unknown[]) => picturesOf(...a),
  dropUnused: (...a: unknown[]) => dropUnused(...a),
}));
const NOTHING_TAKEN = { goods: 0, settled: 0, failed: 0, problem: null };

const ID = "6c1f8a52-0d9e-4c7b-9a51-3a8f7e2b1c40";
const ID2 = "0b2e7d14-5f3a-4e61-8c09-1d4a6b7c8e92";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const income = {
  income_date: "2026-12-17",
  category_id: ID,
  amount: "1.000.000",
  payment_method_id: ID,
  account_id: ID2,
  description: "Tiền phòng 101 · Lan",
};

/** The month that the records below are of: one of another month says where it is (FR-F27). */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-20T05:00:00Z") });
  server = fakeClient({ isManager: true });
  updateTag.mockClear();
  takeSoldGoods.mockReset().mockResolvedValue(NOTHING_TAKEN);
  picturesOf.mockReset().mockResolvedValue([]);
  dropUnused.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("only managers write finance records", () => {
  it("refuses every action for a non-manager without touching the database", async () => {
    server = fakeClient({ isManager: false });
    for (const action of [saveIncome, saveExpense]) {
      expect(await action(form({}))).toEqual({ message: NO_PERMISSION });
    }
    for (const action of [deleteIncomes, deleteExpenses, takeStock]) {
      expect(await action([ID])).toEqual({ message: NO_PERMISSION });
    }
    expect(
      await saveIncomeSource({
        book: "resort",
        name: "Bán lúa",
        is_active: true,
      }),
    ).toEqual({ message: NO_PERMISSION });
    for (const state of [
      await moveExpenses([ID], ID2),
      await settleMonth("garden", "2026-12", 1),
    ]) {
      expect(state).toEqual({ message: NO_PERMISSION });
    }
    expect(server.from).not.toHaveBeenCalled();
  });
});

describe("saveIncome (FR-F03)", () => {
  it("inserts an income", async () => {
    const insert = fakeQuery({ data: [{ id: ID }] });
    server = fakeClient({ isManager: true, queries: [insert] });

    const state = await saveIncome(form(income));

    expect(state).toEqual({
      ok: true,
      id: ID,
      ids: [ID],
      message: "Đã ghi khoản thu.",
    });
    expect(server.from).toHaveBeenCalledWith("incomes");
    expect(argOf(insert, "insert")).toMatchObject([
      { amount: 1_000_000, items: [] },
    ]);
  });

  it("says where to find an income of another month (FR-F27)", async () => {
    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ data: [{ id: ID }] })],
    });
    const state = await saveIncome(
      form({ ...income, income_date: "2025-11-17" }),
    );
    expect(state).toMatchObject({
      ok: true,
      elsewhere: "Ngày 17/11/2025: xem ở danh sách tháng 11/2025.",
    });
  });

  it("saves what was sold, and clears it for a total only (FR-F25)", async () => {
    const insert = fakeQuery({ data: [{ id: ID }] });
    const update = fakeQuery({ data: [{ id: ID }] });
    server = fakeClient({ isManager: true, queries: [insert, update] });
    const items = [
      { name: "Nước suối", quantity: 3, unit: "", unit_price: 15_000 },
      { name: "Trà đá", quantity: 1, unit: "", unit_price: 0 },
    ];

    // The amount on the form is not trusted: the list decides.
    await saveIncome(form({ ...income, items: JSON.stringify(items) }));
    await saveIncome(form({ ...income, id: ID }));

    expect(argOf(insert, "insert")).toMatchObject([{ amount: 45_000, items }]);
    expect(argOf(update, "update")).toMatchObject({
      amount: 1_000_000,
      items: [],
    });
  });

  it("updates only a record that is not cancelled", async () => {
    const update = fakeQuery({ data: [{ id: ID }] });
    server = fakeClient({ isManager: true, queries: [update] });

    await saveIncome(form({ ...income, id: ID }));

    expect(argOf(update, "update")).not.toHaveProperty("id");
    expect(update.calls).toContainEqual(["eq", "id", ID]);
    expect(update.calls).toContainEqual(["is", "voided_at", null]);
  });

  describe("over the version on screen (FR-F06)", () => {
    const SEEN = "2026-12-17T03:04:05.123456+00:00";
    const row = {
      ...income,
      id: ID,
      amount: 1_000_000,
      items: [],
      voided_at: null,
    };
    async function edit(...found: Array<Record<string, unknown> | null>) {
      const update = fakeQuery({ data: found.length > 0 ? [] : [{ id: ID }] });
      const read = fakeQuery({ data: found[0] });
      server = fakeClient({ isManager: true, queries: [update, read] });
      const state = await saveIncome(
        form({ ...income, id: ID, updated_at: SEEN }),
      );
      return { state, update };
    }

    it("saves when nobody changed it", async () => {
      const { state, update } = await edit();
      expect(state.ok).toBe(true);
      expect(update.calls).toContainEqual(["eq", "updated_at", SEEN]);
      expect(argOf(update, "update")).not.toHaveProperty("updated_at");
    });

    it("does not overwrite somebody else's change, and refreshes", async () => {
      const { state } = await edit({ ...row, amount: 900_000 });
      expect(state.ok).toBeUndefined();
      expect(state.message).toContain("vừa được sửa ở nơi khác");
      expect(server.from).toHaveBeenCalledTimes(2);
      expect(updateTag).toHaveBeenCalledWith("finance");
    });

    it("counts as saved when an earlier answer was lost", async () => {
      expect((await edit(row)).state.ok).toBe(true);
    });

    it("compares the items whatever the order of their keys (FR-F25)", async () => {
      const item = { name: "Cơm", quantity: 2, unit: "", unit_price: 90_000 };
      const save = async (stored: Record<string, unknown>) => {
        server = fakeClient({
          isManager: true,
          queries: [
            fakeQuery({ data: [] }),
            fakeQuery({ data: { ...row, amount: 180_000, items: [stored] } }),
          ],
        });
        return saveIncome(
          form({
            ...income,
            id: ID,
            updated_at: SEEN,
            items: JSON.stringify([item]),
          }),
        );
      };
      // jsonb gives its keys back in an order of its own.
      const { unit_price, ...rest } = item;
      expect((await save({ unit_price, ...rest })).ok).toBe(true);
      expect((await save({ ...item, name: "Cơm chiên" })).ok).toBeUndefined();
    });

    it("says so when the income is deleted or cancelled", async () => {
      for (const gone of [null, { ...row, voided_at: SEEN }]) {
        const { state } = await edit(gone);
        expect(state.message).toContain("Không tìm thấy chứng từ");
      }
    });
  });

  it("shows the database's own message for a business rule", async () => {
    const insert = fakeQuery({
      data: null,
      error: { code: "P0001", message: "Chứng từ đã hủy, không sửa được." },
    });
    server = fakeClient({ isManager: true, queries: [insert] });

    const state = await saveIncome(form(income));

    expect(state).toEqual({ message: "Chứng từ đã hủy, không sửa được." });
    expect(updateTag).not.toHaveBeenCalled();
  });
});

describe("goods that are sold leave the stock (FR-I15)", () => {
  const items = [
    { name: "Bia Tiger", quantity: 2, unit: "lon", unit_price: 20_000 },
  ];
  const sold = { ...income, items: JSON.stringify(items) };
  const inserted = () =>
    fakeClient({
      isManager: true,
      queries: [fakeQuery({ data: [{ id: ID }] })],
    });

  it("takes them after the income is saved, with the choices of the form", async () => {
    server = inserted();
    takeSoldGoods.mockResolvedValue({ ...NOTHING_TAKEN, goods: 1, settled: 1 });
    const link = {
      key: "bia tiger\nlon",
      name: "Bia Tiger",
      unit: "lon",
      item_id: ID2,
      quantity: 1,
    };
    const state = await saveIncome(
      form({ ...sold, sale_links: JSON.stringify([link]) }),
    );
    expect(state).toMatchObject({
      ok: true,
      message: "Đã ghi khoản thu.",
      note: "Đã trừ kho 1 mặt hàng.",
    });
    expect(takeSoldGoods).toHaveBeenCalledWith(
      server,
      [{ id: ID, income_date: "2026-12-17", items }],
      [link],
    );
    expect(updateTag).toHaveBeenCalledWith("inventory");
  });

  it("keeps the income when there is not enough, and says so", async () => {
    server = inserted();
    takeSoldGoods.mockResolvedValue({
      ...NOTHING_TAKEN,
      failed: 1,
      problem: "Kho chính chỉ còn 1 lon.",
    });
    expect(await saveIncome(form(sold))).toMatchObject({
      ok: true,
      message: "Đã ghi khoản thu.",
      warning: "Chưa trừ kho: Kho chính chỉ còn 1 lon.",
    });
  });

  it("asks nothing for an income without a list, unless it is an edit", async () => {
    server = inserted();
    await saveIncome(form(income));
    expect(takeSoldGoods).not.toHaveBeenCalled();
    server = inserted();
    await saveIncome(form({ ...income, id: ID }));
    expect(takeSoldGoods).toHaveBeenCalledWith(
      server,
      [{ id: ID, income_date: "2026-12-17", items: [] }],
      [],
    );
  });

  it("does not touch the stock when the income was not saved", async () => {
    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ error: { code: "P0001", message: "Không." } })],
    });
    await saveIncome(form(sold));
    expect(takeSoldGoods).not.toHaveBeenCalled();
  });

  it("gives every part of a receipt its own goods", async () => {
    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ data: [{ id: ID }, { id: ID2 }] })],
    });
    const parts = [
      { category_id: ID, amount: 500_000, description: "Phòng" },
      { category_id: ID2, items, description: "Đồ uống" },
    ];
    await saveIncome(form({ ...income, parts: JSON.stringify(parts) }));
    expect(takeSoldGoods.mock.calls[0][1]).toEqual([
      { id: ID2, income_date: "2026-12-17", items },
    ]);
  });

  it("takes what was left behind later, the oldest first", async () => {
    const rows = [{ id: ID, income_date: "2026-12-17", items }];
    const read = fakeQuery({ data: rows });
    server = fakeClient({ isManager: true, queries: [read] });
    takeSoldGoods.mockResolvedValue({ ...NOTHING_TAKEN, goods: 1, settled: 1 });
    expect(await takeStock([ID])).toEqual({
      ok: true,
      message: "Đã trừ kho 1 khoản thu.",
    });
    expect(argOf(read, "order")).toBe("income_date");
    expect(takeSoldGoods).toHaveBeenCalledWith(server, rows);

    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ data: rows })],
    });
    takeSoldGoods.mockResolvedValue({
      ...NOTHING_TAKEN,
      settled: 1,
      failed: 2,
      problem: "Kho chính chỉ còn 1 lon.",
    });
    const state = await takeStock([ID]);
    expect(state.ok).toBeUndefined();
    expect(state.message).toBe(
      "Đã trừ kho 1 khoản thu, còn 2 khoản chưa trừ được. Kho chính chỉ còn 1 lon.",
    );
  });

  it("shows the goods that came back with a deleted income", async () => {
    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ data: [{ id: ID }] })],
    });
    await deleteIncomes([ID]);
    expect(updateTag).toHaveBeenCalledWith("inventory");
  });
});

describe("deleting one or more records (FR-F12)", () => {
  it("lets the pictures of the bills go with them (FR-F26)", async () => {
    picturesOf.mockResolvedValue(["picture"]);
    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ data: [{ id: ID }] })],
    });
    await deleteExpenses([ID]);
    expect(picturesOf).toHaveBeenCalledWith(server, "expense", [ID]);
    expect(dropUnused).toHaveBeenCalledWith(server, ["picture"]);
  });

  it("deletes the chosen records for good", async () => {
    for (const [action, table, message] of [
      [deleteIncomes, "incomes", "Đã xóa 2 khoản thu."],
      [deleteExpenses, "expenses", "Đã xóa 2 khoản chi."],
    ] as const) {
      const query = fakeQuery({ data: [{ id: ID }, { id: ID2 }] });
      server = fakeClient({ isManager: true, queries: [query] });
      expect(await action([ID, ID2, ID])).toEqual({ ok: true, message });
      expect(server.from).toHaveBeenCalledWith(table);
      expect(query.calls).toEqual([
        ["delete"],
        ["in", "id", [ID, ID2]],
        ["select", "id"],
      ]);
    }
  });

  it("says when some or all were already gone", async () => {
    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ data: [{ id: ID }] }), fakeQuery({ data: [] })],
    });
    expect((await deleteIncomes([ID, ID2])).message).toBe(
      "Đã xóa 1 khoản thu. 1 khoản đã không còn từ trước.",
    );
    const none = await deleteIncomes([ID]);
    expect(none.ok).toBeUndefined();
    expect(none.message).toContain("Không tìm thấy chứng từ");
  });

  it("refuses an empty list or a bad id without touching the database", async () => {
    for (const ids of [[], ["x"], [ID, "x"]]) {
      expect((await deleteExpenses(ids)).ok).toBeUndefined();
    }
    expect(server.from).not.toHaveBeenCalled();
  });

  it("sends long lists in batches and reports how far it got", async () => {
    const ids = Array.from(
      { length: 150 },
      (_, i) => `${ID.slice(0, -3)}${String(i).padStart(3, "0")}`,
    );
    const first = fakeQuery({ data: ids.slice(0, 100).map((id) => ({ id })) });
    server = fakeClient({
      isManager: true,
      queries: [first, fakeQuery({ error: { message: "mất kết nối" } })],
    });
    const state = await deleteIncomes(ids);
    expect(state.ok).toBeUndefined();
    expect(state.message).toMatch(/Mới xóa được 100 khoản thu.*mất kết nối/);
    expect(updateTag).toHaveBeenCalledWith("finance");
  });
});

describe("expenses (FR-E02, FR-E04, FR-E05)", () => {
  it("creates an expense with an empty supplier stored as null", async () => {
    const insert = fakeQuery({ data: [{ id: ID }] });
    server = fakeClient({ isManager: true, queries: [insert] });

    const state = await saveExpense(
      form({
        expense_date: "2026-12-17",
        category_id: ID,
        department_id: ID2,
        description: "Rau củ",
        amount: "3.920.000",
        status: "paid",
        account_id: ID2,
      }),
    );

    expect(state.message).toBe("Đã tạo khoản chi.");
    expect(argOf(insert, "insert")).toMatchObject([
      {
        status: "paid",
        amount: 3_920_000,
        supplier_name: null,
        account_id: ID2,
      },
    ]);
  });

  it("saves the items with the expense, and clears them for a total only (FR-E06)", async () => {
    const insert = fakeQuery({ data: [{ id: ID }] });
    const update = fakeQuery({ data: [{ id: ID }] });
    server = fakeClient({ isManager: true, queries: [insert, update] });
    const values = {
      expense_date: "2026-12-17",
      category_id: ID,
      department_id: ID2,
      description: "Đi chợ",
      status: "draft",
    };
    const items = [
      { name: "Mực", quantity: 2, unit: "con", unit_price: 20_000 },
    ];

    await saveExpense(form({ ...values, items: JSON.stringify(items) }));
    await saveExpense(form({ ...values, id: ID, amount: "40.000" }));

    expect(argOf(insert, "insert")).toMatchObject([{ amount: 40_000, items }]);
    expect(argOf(update, "update")).toMatchObject({
      amount: 40_000,
      items: [],
    });
  });
});

describe("saveIncome with several sources (FR-F09)", () => {
  const split = (parts: unknown) => {
    const data = form(income);
    data.set("parts", JSON.stringify(parts));
    return data;
  };
  const parts = [
    { category_id: ID, amount: 1_625_000, description: "Thêm giờ" },
    { category_id: ID2, amount: 675_000, description: "Đồ ăn" },
  ];

  it("inserts all the incomes in one statement", async () => {
    const query = fakeQuery({ data: [{ id: ID }, { id: ID2 }] });
    server = fakeClient({ isManager: true, queries: [query] });
    const state = await saveIncome(split(parts));
    expect(state).toMatchObject({ ok: true, message: "Đã ghi 2 khoản thu." });
    expect(server.from).toHaveBeenCalledTimes(1);
    expect(argOf(query, "insert")).toEqual(
      parts.map((part) => expect.objectContaining(part)),
    );
  });

  it("writes nothing when one source is wrong", async () => {
    const state = await saveIncome(
      split([parts[0], { ...parts[1], amount: 0 }]),
    );
    expect(state.errors?.parts).toMatch(/Khoản 2/);
    expect(server.from).not.toHaveBeenCalled();
  });
});

describe("saving again after a lost answer (NFR-10)", () => {
  const duplicate = {
    code: "23505",
    message: 'duplicate key value violates unique constraint "incomes_pkey"',
  };
  const again = { ...income, request_id: ID };
  const saved = {
    id: ID,
    number: "PT-1",
    income_date: income.income_date,
    category_id: ID,
    amount: 1_000_000,
    items: [],
    payment_method_id: ID,
    account_id: ID2,
    description: income.description,
  };

  it("uses the form's id for the new record", async () => {
    const insert = fakeQuery({ data: [{ id: ID }] });
    server = fakeClient({ isManager: true, queries: [insert] });
    await saveIncome(form(again));
    expect(argOf(insert, "insert")).toMatchObject([{ id: ID }]);
  });

  it("counts a record that is already there as saved", async () => {
    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ error: duplicate }), fakeQuery({ data: [saved] })],
    });
    expect(await saveIncome(form(again))).toEqual({
      ok: true,
      id: ID,
      ids: [ID],
      message: "Đã ghi khoản thu.",
    });
    expect(updateTag).toHaveBeenCalled();
  });

  it("says so when the form was changed after the first save", async () => {
    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ error: duplicate }), fakeQuery({ data: [saved] })],
    });
    const state = await saveIncome(form({ ...again, amount: "2.000.000" }));
    expect(state.ok).toBeUndefined();
    expect(state.message).toMatch(/đã được lưu ở lần bấm trước/);
  });

  it("gives every part of a split receipt its own fixed id", async () => {
    const insert = fakeQuery({ data: [{ id: ID }] });
    server = fakeClient({ isManager: true, queries: [insert] });
    const part = { category_id: ID, amount: 1000, description: "Phòng" };
    await saveIncome(form({ ...again, parts: JSON.stringify([part, part]) }));
    expect(argOf(insert, "insert")).toMatchObject([
      { id: ID },
      { id: ID.replace(/40$/, "41") },
    ]);
  });

  it("does not call a database that is silent a missing permission", async () => {
    server = fakeClient();
    server.rpc.mockResolvedValue({
      data: null,
      error: { code: "", message: "TypeError: fetch failed" },
    } as never);
    await expect(saveIncome(form(income))).rejects.toThrow("fetch failed");
  });
});

it("asks nothing of the resort's stock for fish that was sold (FR-F29)", async () => {
  server = fakeClient({
    isManager: true,
    queries: [
      fakeQuery({ data: [{ id: ID }] }),
      fakeQuery({ data: [{ id: ID }] }),
    ],
  });
  const items = [
    { name: "Bia Tiger", quantity: 1, unit: "lon", unit_price: 1000 },
  ];
  const sale = { ...income, amount: "1000", items: JSON.stringify(items) };
  expect((await saveIncome(form({ ...sale, book: "fish" }))).ok).toBe(true);
  expect(takeSoldGoods).not.toHaveBeenCalled();
  expect((await saveIncome(form({ ...sale, book: "resort" }))).ok).toBe(true);
  expect(takeSoldGoods).toHaveBeenCalledTimes(1);
});

describe("saveIncomeSource (FR-F24)", () => {
  const SOURCES = [
    { id: ID, name: "Nhà hàng", is_active: true, sort_order: 2 },
    { id: ID2, name: "Bán cá", is_active: true, sort_order: 5 },
    { id: "hidden", name: "Bán lúa", is_active: false, sort_order: 5 },
    { id: "other", name: "Khác", is_active: true, sort_order: 6 },
  ];
  /** The list is read first; `write` answers what follows. */
  function given(write = fakeQuery({ data: [{ id: "saved" }] })) {
    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ data: SOURCES }), write],
    });
    return write;
  }
  const writes = () => server.from.mock.calls.length - 1;

  it("keeps the sources of each book apart (FR-F29)", async () => {
    const list = fakeQuery({ data: [] });
    const write = fakeQuery({ data: [{ id: "saved" }] });
    server = fakeClient({ isManager: true, queries: [list, write] });
    await saveIncomeSource({ book: "fish", name: "Bán cá", is_active: true });
    expect(list.calls).toContainEqual(["eq", "book", "fish"]);
    expect(argOf(write, "insert")).toMatchObject({ book: "fish" });
  });

  it("adds one before 'Khác' and refreshes the lists and the drop-downs", async () => {
    const write = given();
    expect(
      await saveIncomeSource({
        book: "resort",
        name: "  Bán   tôm ",
        is_active: true,
      }),
    ).toEqual({
      ok: true,
      id: "saved",
      message: 'Đã thêm nguồn thu "Bán tôm".',
    });
    expect(server.from).toHaveBeenLastCalledWith("income_categories");
    expect(argOf(write, "insert")).toEqual({
      name: "Bán tôm",
      book: "resort",
      sort_order: 5,
    });
    expect(updateTag.mock.calls.flat().sort()).toEqual([
      "finance",
      "finance-catalogs",
    ]);
  });

  it("gives the one that is there instead of making a second", async () => {
    given();
    expect(
      await saveIncomeSource({
        book: "resort",
        name: "bán CÁ",
        is_active: true,
      }),
    ).toMatchObject({ ok: true, id: ID2 });
    expect(writes()).toBe(0);
  });

  it("brings a hidden one back when it is added again", async () => {
    const write = given(fakeQuery({ data: [{ id: "hidden" }] }));
    expect(
      await saveIncomeSource({
        book: "resort",
        name: "Bán lúa",
        is_active: true,
      }),
    ).toMatchObject({ ok: true, id: "hidden" });
    expect(argOf(write, "update")).toEqual({ is_active: true });
    expect(write.calls).toContainEqual(["eq", "id", "hidden"]);
  });

  it("renames, and hides without touching the name", async () => {
    let write = given();
    expect(
      await saveIncomeSource({
        book: "resort",
        id: ID2,
        name: "Bán cá tra",
        is_active: true,
      }),
    ).toMatchObject({ message: 'Đã đổi tên "Bán cá" thành "Bán cá tra".' });
    expect(argOf(write, "update")).toEqual({
      name: "Bán cá tra",
      is_active: true,
    });

    write = given();
    expect(
      await saveIncomeSource({
        book: "resort",
        id: ID,
        name: "Nhà hàng",
        is_active: false,
      }),
    ).toMatchObject({ ok: true });
    expect(argOf(write, "update")).toEqual({
      name: "Nhà hàng",
      is_active: false,
    });
  });

  it("refuses a name that is taken, needed by a rule, or empty", async () => {
    given();
    expect(
      await saveIncomeSource({
        book: "resort",
        id: ID2,
        name: "Bán Lúa",
        is_active: true,
      }),
    ).toEqual({
      message: 'Đã có nguồn thu "Bán lúa" (đang ẩn). Hãy chọn tên khác.',
    });
    given();
    const fixed = await saveIncomeSource({
      book: "resort",
      id: ID,
      name: "Quán ăn",
      is_active: true,
    });
    expect(fixed.ok).toBeUndefined();
    expect(fixed.message).toContain('"Nhà hàng" giữ nguyên tên');
    given();
    expect(
      await saveIncomeSource({ book: "resort", name: "  ", is_active: true }),
    ).toEqual({
      message: "Nhập tên nguồn thu.",
    });
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("says so when the source is gone or somebody was faster", async () => {
    given();
    expect(
      (
        await saveIncomeSource({
          book: "resort",
          id: "gone",
          name: "X",
          is_active: true,
        })
      ).message,
    ).toContain("Không tìm thấy nguồn thu");
    given(fakeQuery({ error: { code: "23505", message: "duplicate key" } }));
    expect(
      (
        await saveIncomeSource({
          book: "resort",
          name: "Bán tôm",
          is_active: true,
        })
      ).message,
    ).toContain("vừa có người thêm");
    expect(updateTag).not.toHaveBeenCalled();
  });
});
