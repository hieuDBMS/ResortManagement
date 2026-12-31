import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  importContext,
  importExpenses,
  type ExpenseImport,
} from "@/app/(manager)/finance/actions";
import { CATALOG_TAG, FINANCE_TAG } from "@/lib/cache";
import { NO_PERMISSION } from "@/lib/finance/errors";
import { MAX_IMPORT_EXPENSES } from "@/lib/finance/expense-import";
import {
  argOf,
  fakeClient,
  fakeQuery,
  type FakeClient,
  type FakeQuery,
} from "@/test/fake-supabase";

let server: FakeClient;
vi.mock("@/lib/supabase/server", () => ({ createClient: () => server }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/inventory/sale-sync", () => ({ takeSoldGoods: vi.fn() }));
vi.mock("@/lib/receipts/store", () => ({
  picturesOf: vi.fn(),
  dropUnused: vi.fn(),
}));
const updateTag = vi.fn();
vi.mock("next/cache", () => ({
  updateTag: (...a: unknown[]) => updateTag(...a),
}));

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [REQUEST, DAILY, GARDEN, HENS, FUND, CASH, FEED, OWED, FOOD] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9,
].map(id);
const items = [
  { name: "Cám viên", quantity: 2, unit: "bao", unit_price: 350_000 },
  { name: "Xăng", quantity: 1, unit: "", unit_price: 50_000 },
];
const input = (more: Partial<ExpenseImport> = {}): ExpenseImport => ({
  request_id: REQUEST,
  account_id: FUND,
  payment_method_id: CASH,
  expenses: [
    {
      expense_date: "2026-12-08",
      department: { id: HENS },
      category: { id: FEED },
      description: "Chi phí gà",
      items,
    },
    {
      expense_date: "2026-12-09",
      department: { id: GARDEN },
      category: { id: DAILY },
      description: "Chi phí vườn",
      items: [items[1]],
    },
  ],
  ...more,
});
type Entry = {
  id: string;
  name: string;
  book: string;
  is_active?: boolean;
  code?: string;
  sort_order?: number;
};
const known = (...entries: Entry[]) =>
  fakeQuery({ data: entries.map((one) => ({ is_active: true, ...one })) });
/** What is on the lists: the hens and the garden, each with a kind of its own. */
const departments = () =>
  known(
    { id: HENS, name: "Nuôi gà", book: "poultry", code: "NG" },
    { id: GARDEN, name: "Vườn", book: "garden", code: "GA" },
    { id: id(20), name: "Nhà hàng", book: "resort", code: "NH" },
  );
const kinds = () =>
  known(
    { id: FEED, name: "Chi hằng ngày", book: "poultry", sort_order: 4 },
    { id: DAILY, name: "Chi hằng ngày", book: "garden", sort_order: 0 },
    { id: FOOD, name: "Thực phẩm", book: "resort", sort_order: 1 },
  );
const boss = () => fakeQuery({ data: { id: OWED } });
const use = (...queries: FakeQuery[]) => {
  server = fakeClient({ isManager: true, queries });
};
const plain = (text?: string) => text?.replace(/\s/g, " ");

beforeEach(() => {
  server = fakeClient({ isManager: true });
  updateTag.mockClear();
});

describe("importExpenses (FR-E08)", () => {
  it("is for managers only", async () => {
    server = fakeClient({ isManager: false });
    expect(await importExpenses(input())).toEqual({ message: NO_PERMISSION });
    expect(await importContext("2026-12-01", "2026-12-31")).toEqual({
      data: null,
      error: NO_PERMISSION,
    });
    expect(server.from).not.toHaveBeenCalled();
  });

  it("records all days in one statement, each in the book of its area (FR-F29)", async () => {
    const insert = fakeQuery({ data: [{ id: REQUEST }, { id: id(9) }] });
    use(departments(), kinds(), boss(), insert);
    const state = await importExpenses(input());

    expect(state.ok).toBe(true);
    expect(plain(state.message)).toBe(
      "Đã ghi 2 khoản chi từ file Excel: Vườn 50.000 ₫; Gà vịt 750.000 ₫.",
    );
    const rows = argOf(insert, "insert") as Array<{ id: string }>;
    expect(rows).toMatchObject([
      {
        id: REQUEST,
        expense_date: "2026-12-08",
        amount: 750_000,
        department_id: HENS,
        category_id: FEED,
        // Only the resort has funds: the boss pays the others back (FR-F30).
        account_id: OWED,
        payment_method_id: CASH,
        status: "paid",
        supplier_name: null,
        items,
      },
      { amount: 50_000, department_id: GARDEN, category_id: DAILY },
    ]);
    expect(new Set(rows.map((row) => row.id)).size).toBe(2);
    expect(updateTag).toHaveBeenCalledWith(FINANCE_TAG);
    expect(updateTag).not.toHaveBeenCalledWith(CATALOG_TAG);
  });

  it("takes what the restaurant bought from the fund, or leaves it to the boss", async () => {
    const [first] = input().expenses;
    const ours = {
      ...first,
      department: { id: id(20) },
      category: { id: FOOD },
    };
    const paid = fakeQuery({ data: [{ id: REQUEST }] });
    use(departments(), kinds(), paid);
    await importExpenses(input({ expenses: [ours] }));
    expect(argOf(paid, "insert")).toMatchObject([{ account_id: FUND }]);

    const both = fakeQuery({ data: [{ id: REQUEST }, { id: id(9) }] });
    use(departments(), kinds(), boss(), both);
    await importExpenses(input({ expenses: [ours, first] }));
    expect(argOf(both, "insert")).toMatchObject([
      { account_id: FUND },
      { account_id: OWED },
    ]);

    const owed = fakeQuery({ data: [{ id: REQUEST }] });
    use(departments(), kinds(), boss(), owed);
    await importExpenses(input({ account_id: "boss", expenses: [ours] }));
    expect(argOf(owed, "insert")).toMatchObject([{ account_id: OWED }]);
  });

  it("records nothing when the boss's account cannot be read", async () => {
    use(
      departments(),
      kinds(),
      fakeQuery({ data: null, error: { message: "đứt" } }),
    );
    expect(await importExpenses(input())).toEqual({
      message: expect.any(String),
    });
    expect(server.from).not.toHaveBeenCalledWith("expenses");
  });

  it("adds a department and a kind that are missing, once each, in their area", async () => {
    const newDepartment = fakeQuery({ data: [{ id: id(21) }] });
    const newKind = fakeQuery({ data: [{ id: id(22) }] });
    const insert = fakeQuery({ data: [] });
    use(departments(), kinds(), newDepartment, newKind, boss(), insert);
    const [first, second] = input().expenses;
    const goats = { ...first, department: { name: "Nuôi dê" } };
    const state = await importExpenses(
      input({
        expenses: [
          { ...goats, category: { name: "Thuốc thú y" } },
          {
            ...second,
            department: { name: " vườn " },
            category: { name: "chi hằng ngày" },
          },
          { ...goats, category: { name: "thuốc thú y" } },
        ],
      }),
    );

    expect(state.ok).toBe(true);
    expect(argOf(newDepartment, "insert")).toEqual({
      name: "Nuôi dê",
      code: "NUOIDE",
      book: "poultry",
    });
    expect(argOf(newKind, "insert")).toEqual({
      name: "Thuốc thú y",
      book: "poultry",
      sort_order: 4,
    });
    expect(argOf(insert, "insert")).toMatchObject([
      { category_id: id(22), department_id: id(21) },
      { category_id: DAILY, department_id: GARDEN },
      { category_id: id(22), department_id: id(21) },
    ]);
    expect(updateTag).toHaveBeenCalledWith(CATALOG_TAG);
  });

  it("brings back a hidden department rather than adding a second one", async () => {
    const show = fakeQuery({ data: [{ id: HENS }] });
    const insert = fakeQuery({ data: [] });
    use(
      known({
        id: HENS,
        name: "Nuôi gà",
        book: "poultry",
        code: "NG",
        is_active: false,
      }),
      kinds(),
      show,
      boss(),
      insert,
    );
    const [first] = input().expenses;
    await importExpenses(
      input({ expenses: [{ ...first, department: { name: "nuôi gà" } }] }),
    );
    expect(argOf(show, "update")).toEqual({ is_active: true });
    expect(argOf(insert, "insert")).toMatchObject([{ department_id: HENS }]);
  });

  it("refuses a kind of another area, and what is gone from the lists", async () => {
    const [first] = input().expenses;
    for (const wrong of [
      { ...first, category: { id: DAILY } },
      { ...first, department: { id: id(29) } },
    ]) {
      use(departments(), kinds());
      const state = await importExpenses(input({ expenses: [wrong] }));
      expect(state.message).toContain("vừa được đổi");
      expect(server.from).toHaveBeenCalledTimes(2);
    }
  });

  it("records nothing when a department cannot be added", async () => {
    use(departments(), kinds(), fakeQuery({ data: [] }));
    const [first] = input().expenses;
    expect(
      await importExpenses(
        input({ expenses: [{ ...first, department: { name: "Nuôi dê" } }] }),
      ),
    ).toEqual({ message: NO_PERMISSION });
    expect(server.from).not.toHaveBeenCalledWith("expenses");
  });

  it("checks every expense, and records none when one is wrong", async () => {
    const [first, second] = input().expenses;
    for (const wrong of [
      { ...second, expense_date: "2026-13-01" },
      { ...second, description: "" },
      { ...second, items: [{ ...items[0], unit_price: -1 }] },
    ]) {
      use(departments(), kinds(), boss());
      const state = await importExpenses(input({ expenses: [first, wrong] }));
      expect(state.ok).toBeUndefined();
      expect(state.message).toMatch(/^Khoản 2: ./);
      expect(server.from).not.toHaveBeenCalledWith("expenses");
    }
  });

  it("wants between one and a hundred", async () => {
    const [first] = input().expenses;
    const many = Array.from({ length: MAX_IMPORT_EXPENSES + 1 }, () => first);
    expect(await importExpenses(input({ expenses: [] }))).toHaveProperty(
      "message",
      "Chọn ít nhất một khoản để ghi.",
    );
    expect((await importExpenses(input({ expenses: many }))).message).toContain(
      "tối đa 100",
    );
    expect(server.from).not.toHaveBeenCalled();
  });

  it("says that it is saved when the first answer was lost", async () => {
    const first = fakeQuery({ data: [] });
    use(departments(), kinds(), boss(), first);
    await importExpenses(input());
    const saved = argOf(first, "insert");
    use(
      departments(),
      kinds(),
      boss(),
      fakeQuery({ error: { code: "23505", message: "duplicate key" } }),
      fakeQuery({ data: saved }),
    );
    expect(await importExpenses(input())).toMatchObject({ ok: true });
  });
});

describe("importContext (FR-E08)", () => {
  it("gives the places of all areas and what they have on those days", async () => {
    const row = {
      expense_date: "2026-12-08",
      department_id: HENS,
      description: "Chi phí gà",
      amount: 750_000,
      items,
      departments: { name: "Nuôi gà" },
      expense_categories: { name: "Khác" },
      accounts: { name: "Quỹ" },
    };
    const none = () => fakeQuery({ data: [] });
    const hens = fakeQuery({
      data: [
        { ...row, id: id(7), status: "paid" },
        { ...row, id: id(8), status: "void" },
      ],
    });
    use(
      departments(),
      kinds(),
      fakeQuery({ data: [{ id: FUND, name: "Quỹ tiền mặt", kind: "cash" }] }),
      fakeQuery({ data: [{ default_account_id: FUND }] }),
      none(),
      none(),
      none(),
      none(),
      hens,
    );
    const { data } = await importContext("2026-12-08", "2026-12-09");
    expect(data!.places).toMatchObject({
      departments: [
        { book: "poultry" },
        { book: "garden" },
        { book: "resort" },
      ],
      funds: [{ id: FUND }],
      cash: FUND,
    });
    expect(data!.recorded).toHaveLength(1);
    expect(data!.recorded[0]).toMatchObject({
      expense_date: "2026-12-08",
      department_id: HENS,
      amount: 750_000,
      items,
    });
    expect(hens.calls).toContainEqual([
      "eq",
      "expense_categories.book",
      "poultry",
    ]);
    expect(hens.calls).toContainEqual(["gte", "expense_date", "2026-12-08"]);
    expect(hens.calls).toContainEqual(["lte", "expense_date", "2026-12-09"]);
  });

  it("asks nothing for days that are none", async () => {
    expect((await importContext("", "x")).error).toContain("không hợp lệ");
    expect(server.from).not.toHaveBeenCalled();
  });
});
