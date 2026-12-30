import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  importExpenses,
  recordedExpenses,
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

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const [REQUEST, FARM, GARDEN, HENS, FUND, CASH] = [1, 2, 3, 4, 5, 6].map(id);
const items = [
  { name: "Cám viên", quantity: 2, unit: "bao", unit_price: 350_000 },
  { name: "Xăng", quantity: 1, unit: "", unit_price: 50_000 },
];
const input = (more: Partial<ExpenseImport> = {}): ExpenseImport => ({
  request_id: REQUEST,
  category: { id: FARM },
  account_id: FUND,
  payment_method_id: CASH,
  expenses: [
    {
      expense_date: "2026-12-08",
      department: { id: HENS },
      description: "Chi phí gà",
      items,
    },
    {
      expense_date: "2026-12-09",
      department: { id: GARDEN },
      description: "Chi phí vườn",
      items: [items[1]],
    },
  ],
  ...more,
});
const plain = (text?: string) => text?.replace(/\s/g, " ");

beforeEach(() => {
  server = fakeClient({ isManager: true });
  updateTag.mockClear();
});

describe("importExpenses (FR-E08)", () => {
  it("is for managers only", async () => {
    server = fakeClient({ isManager: false });
    expect(await importExpenses(input())).toEqual({ message: NO_PERMISSION });
    expect(await recordedExpenses("2026-12-01", "2026-12-31")).toEqual({
      data: null,
      error: NO_PERMISSION,
    });
    expect(server.from).not.toHaveBeenCalled();
  });

  it("records all days in one statement, already paid", async () => {
    const insert = fakeQuery({ data: [{ id: REQUEST }, { id: id(9) }] });
    server = fakeClient({ isManager: true, queries: [insert] });
    const state = await importExpenses(input());

    expect(state.ok).toBe(true);
    expect(plain(state.message)).toBe(
      "Đã ghi 2 khoản chi từ file Excel, tổng 800.000 ₫.",
    );
    expect(server.from).toHaveBeenCalledTimes(1);
    const rows = argOf(insert, "insert") as Array<{ id: string }>;
    expect(rows).toMatchObject([
      {
        id: REQUEST,
        expense_date: "2026-12-08",
        amount: 750_000,
        department_id: HENS,
        category_id: FARM,
        account_id: FUND,
        payment_method_id: CASH,
        status: "paid",
        supplier_name: null,
        items,
      },
      { amount: 50_000, department_id: GARDEN },
    ]);
    expect(new Set(rows.map((row) => row.id)).size).toBe(2);
    expect(updateTag).toHaveBeenCalledWith(FINANCE_TAG);
    expect(updateTag).not.toHaveBeenCalledWith(CATALOG_TAG);
  });

  it("writes down what the boss pays back, not as money of a fund (FR-F30)", async () => {
    const accounts = fakeQuery({ data: { id: id(8) } });
    const insert = fakeQuery({ data: [{ id: REQUEST }, { id: id(9) }] });
    server = fakeClient({ isManager: true, queries: [accounts, insert] });
    expect((await importExpenses(input({ account_id: "boss" }))).ok).toBe(true);
    expect(argOf(insert, "insert")).toMatchObject([
      { account_id: id(8) },
      { account_id: id(8) },
    ]);

    const silent = fakeQuery({ data: null, error: { message: "đứt" } });
    server = fakeClient({ isManager: true, queries: [silent] });
    const state = await importExpenses(input({ account_id: "boss" }));
    expect(state).toEqual({ message: expect.any(String) });
    expect(server.from).toHaveBeenCalledTimes(1);
  });

  it("adds a department and a category that are missing, once each", async () => {
    const categories = fakeQuery({
      data: [
        { id: id(7), name: "Đồ uống", sort_order: 3 },
        { id: id(8), name: "Khác", sort_order: 11 },
      ].map((one) => ({ ...one, is_active: true, book: "resort" })),
    });
    const newCategory = fakeQuery({ data: [{ id: FARM }] });
    const departments = fakeQuery({
      data: [
        {
          id: GARDEN,
          name: "Vườn",
          is_active: true,
          code: "GA",
          book: "resort",
        },
      ],
    });
    const newDepartment = fakeQuery({ data: [{ id: HENS }] });
    const insert = fakeQuery({ data: [] });
    server = fakeClient({
      isManager: true,
      queries: [categories, newCategory, departments, newDepartment, insert],
    });
    const [first, second] = input().expenses;
    const state = await importExpenses(
      input({
        category: { name: "Trồng trọt" },
        expenses: [
          { ...first, department: { name: "Gà" } },
          { ...second, department: { name: " vườn " } },
          { ...second, department: { name: "gà" } },
        ],
      }),
    );

    expect(state.ok).toBe(true);
    expect(argOf(newCategory, "insert")).toMatchObject({ name: "Trồng trọt" });
    expect(argOf(newDepartment, "insert")).toEqual({ name: "Gà", code: "GA2" });
    expect(argOf(insert, "insert")).toMatchObject([
      { category_id: FARM, department_id: HENS },
      { category_id: FARM, department_id: GARDEN },
      { category_id: FARM, department_id: HENS },
    ]);
    expect(updateTag).toHaveBeenCalledWith(CATALOG_TAG);
  });

  it("brings back a hidden department rather than adding a second one", async () => {
    const departments = fakeQuery({
      data: [
        {
          id: HENS,
          name: "Gà",
          is_active: false,
          code: "GA",
          book: "resort",
        },
      ],
    });
    const show = fakeQuery({ data: [{ id: HENS }] });
    const insert = fakeQuery({ data: [] });
    server = fakeClient({
      isManager: true,
      queries: [departments, show, insert],
    });
    const [first] = input().expenses;
    await importExpenses(
      input({ expenses: [{ ...first, department: { name: "Gà" } }] }),
    );
    expect(argOf(show, "update")).toEqual({ is_active: true });
    expect(argOf(insert, "insert")).toMatchObject([{ department_id: HENS }]);
  });

  it("sends what the ponds spent to the book of the fish (FR-F29)", async () => {
    const departments = fakeQuery({
      data: [
        {
          id: GARDEN,
          name: "Ao cá",
          is_active: true,
          code: "FISH",
          book: "fish",
        },
      ],
    });
    server = fakeClient({ isManager: true, queries: [departments] });
    const [first] = input().expenses;
    const state = await importExpenses(
      input({ expenses: [{ ...first, department: { name: "ao cá" } }] }),
    );
    expect(state.ok).toBeUndefined();
    expect(state.message).toContain('"ao cá" có sổ riêng');
    expect(state.message).toContain('"Thu chi cá"');
    // Nothing was added or recorded.
    expect(server.from).toHaveBeenCalledTimes(1);
  });

  it("records nothing when a department cannot be added", async () => {
    server = fakeClient({
      isManager: true,
      queries: [fakeQuery({ data: [] }), fakeQuery({ data: [] })],
    });
    const [first] = input().expenses;
    expect(
      await importExpenses(
        input({ expenses: [{ ...first, department: { name: "Gà" } }] }),
      ),
    ).toEqual({ message: NO_PERMISSION });
    expect(server.from).toHaveBeenCalledTimes(2);
    expect(server.from).not.toHaveBeenCalledWith("expenses");
  });

  it("checks every expense, and records none when one is wrong", async () => {
    const [first, second] = input().expenses;
    for (const wrong of [
      { ...second, expense_date: "2026-13-01" },
      { ...second, description: "" },
      { ...second, items: [{ ...items[0], unit_price: -1 }] },
      { ...second, department: { id: "garden" } },
    ]) {
      const state = await importExpenses(input({ expenses: [first, wrong] }));
      expect(state.ok).toBeUndefined();
      expect(state.message).toMatch(/^Khoản 2: ./);
    }
    expect(await importExpenses(input({ account_id: "" }))).toMatchObject({
      message: expect.stringMatching(/^Khoản 1: ./),
    });
    expect(server.from).not.toHaveBeenCalled();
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
    server = fakeClient({ isManager: true, queries: [first] });
    await importExpenses(input());
    const saved = argOf(first, "insert");

    server = fakeClient({
      isManager: true,
      queries: [
        fakeQuery({ error: { code: "23505", message: "duplicate key" } }),
        fakeQuery({ data: saved }),
      ],
    });
    expect(await importExpenses(input())).toMatchObject({ ok: true });
  });
});

describe("recordedExpenses (FR-E08)", () => {
  it("gives what is in the books on those days, without cancelled ones", async () => {
    const row = {
      expense_date: "2026-12-08",
      department_id: HENS,
      description: "Chi phí gà",
      amount: 750_000,
      items,
      departments: { name: "Gà" },
      expense_categories: { name: "Khác" },
      accounts: { name: "Quỹ" },
    };
    const list = fakeQuery({
      data: [
        { ...row, id: id(7), status: "paid" },
        { ...row, id: id(8), status: "void" },
      ],
    });
    server = fakeClient({ isManager: true, queries: [list] });
    const { data } = await recordedExpenses("2026-12-08", "2026-12-09");
    expect(data).toHaveLength(1);
    expect(data![0]).toMatchObject({
      expense_date: "2026-12-08",
      department_id: HENS,
      amount: 750_000,
      items,
    });
    expect(list.calls).toContainEqual(["gte", "expense_date", "2026-12-08"]);
    expect(list.calls).toContainEqual(["lte", "expense_date", "2026-12-09"]);
  });

  it("asks nothing for days that are none", async () => {
    expect(await recordedExpenses("", "x")).toEqual({ data: [], error: null });
    expect(server.from).not.toHaveBeenCalled();
  });
});
