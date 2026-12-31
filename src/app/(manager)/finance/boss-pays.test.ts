import { beforeEach, describe, expect, it, vi } from "vitest";

import { moveExpenses, settleMonth } from "@/app/(manager)/finance/actions";
import { CATALOG_TAG, FINANCE_TAG } from "@/lib/cache";
import {
  argOf,
  fakeClient,
  fakeQuery,
  type FakeClient,
  type FakeQuery,
} from "@/test/fake-supabase";

/** Expenses that the boss pays back at the end of the month (FR-F30). */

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
const [FUND, OWED, SETTLED] = [id(901), id(902), id(903)];
const plain = (text?: string) => text?.replace(/\s/g, " ");
const use = (...queries: FakeQuery[]) => {
  server = fakeClient({ isManager: true, queries });
};
const there = (account: string) => fakeQuery({ data: { id: account } });
const gone = () => fakeQuery({ data: null });

beforeEach(() => updateTag.mockClear());

describe("moveExpenses", () => {
  it("moves the chosen ones to another fund", async () => {
    const update = fakeQuery({ data: [{ id: id(1) }, { id: id(2) }] });
    use(update);
    expect(await moveExpenses([id(1), id(2)], FUND)).toEqual({
      ok: true,
      message: "Đã chuyển 2 khoản chi.",
    });
    expect(argOf(update, "update")).toEqual({ account_id: FUND });
    expect(update.calls).toContainEqual(["in", "id", [id(1), id(2)]]);
    expect(update.calls).toContainEqual(["neq", "status", "void"]);
    expect(updateTag).toHaveBeenCalledWith(FINANCE_TAG);
  });

  it("writes them down for the boss, with an entry that is added once", async () => {
    const added = fakeQuery({ data: [{ id: OWED }] });
    const update = fakeQuery({ data: [{ id: id(1) }] });
    use(gone(), added, update);
    expect((await moveExpenses([id(1)], "boss")).ok).toBe(true);
    expect(argOf(added, "insert")).toMatchObject({
      name: "Sếp trả cuối tháng",
      kind: "clearing",
    });
    expect(argOf(update, "update")).toEqual({ account_id: OWED });
    expect(updateTag).toHaveBeenCalledWith(CATALOG_TAG);

    const again = fakeQuery({ data: [{ id: id(1) }] });
    updateTag.mockClear();
    use(there(OWED), again);
    expect((await moveExpenses([id(1)], "boss")).ok).toBe(true);
    expect(argOf(again, "update")).toEqual({ account_id: OWED });
    expect(updateTag).not.toHaveBeenCalledWith(CATALOG_TAG);
  });

  it("says when some or all are gone", async () => {
    use(fakeQuery({ data: [{ id: id(1) }] }));
    expect((await moveExpenses([id(1), id(2)], FUND)).message).toBe(
      "Đã chuyển 1 khoản chi. 1 khoản không còn hoặc đã hủy.",
    );
    use(fakeQuery({ data: [] }));
    expect((await moveExpenses([id(1)], FUND)).ok).toBeUndefined();
  });

  it("refuses an empty list or an unknown fund without touching the database", async () => {
    use();
    expect((await moveExpenses([], FUND)).message).toContain("ít nhất một");
    expect((await moveExpenses([id(1)], "")).message).toContain("lấy từ đâu");
    expect(server.from).not.toHaveBeenCalled();
  });

  it("sends long lists in batches and reports how far it got", async () => {
    const ids = Array.from({ length: 150 }, (_, i) => id(i));
    use(
      fakeQuery({ data: ids.slice(0, 100).map((one) => ({ id: one })) }),
      fakeQuery({ data: null, error: { message: "đứt" } }),
    );
    const state = await moveExpenses(ids, FUND);
    expect(state.ok).toBeUndefined();
    expect(state.message).toContain("Mới chuyển được 100 khoản");
    expect(updateTag).toHaveBeenCalledWith(FINANCE_TAG);
  });
});

describe("settleMonth", () => {
  const waiting = () =>
    fakeQuery({
      data: [
        ["2026-11-30", "Vườn", "5000", "garden"],
        ["2026-12-01", "Vườn", "60000", "garden"],
        ["2026-12-31", "Vườn", "30000", "garden"],
        ["2026-12-31", "Ao tôm", "700000", "fish"],
      ].map(([entry_date, department, amount, book]) => ({
        entry_date,
        department,
        amount,
        book,
      })),
      count: 4,
    });
  const kinds = () => fakeQuery({ data: [{ id: id(1) }, { id: id(2) }] });

  it("marks the area and month that are on screen, and no other", async () => {
    const update = fakeQuery({
      data: [{ amount: 60_000 }, { amount: 30_000 }],
    });
    const own = kinds();
    use(waiting(), own, there(OWED), there(SETTLED), update);
    const state = await settleMonth("garden", "2026-12", 90_000);
    expect(state.ok).toBe(true);
    expect(plain(state.message)).toBe(
      "Đã ghi sếp trả 90.000 ₫: Trồng trọt, tháng 12/2026.",
    );
    expect(own.calls).toContainEqual(["eq", "book", "garden"]);
    expect(update.calls).toEqual([
      ["update", { account_id: SETTLED }],
      ["eq", "account_id", OWED],
      ["eq", "status", "paid"],
      ["in", "category_id", [id(1), id(2)]],
      ["gte", "expense_date", "2026-12-01"],
      ["lte", "expense_date", "2026-12-31"],
      ["select", "amount"],
    ]);
    expect(updateTag).toHaveBeenCalledWith(FINANCE_TAG);
  });

  it("marks nothing when the total is another one by now", async () => {
    use(waiting(), kinds());
    const state = await settleMonth("garden", "2026-12", 60_000);
    expect(state.ok).toBeUndefined();
    expect(plain(state.message)).toContain("vừa đổi thành 90.000 ₫");
    expect(server.from).not.toHaveBeenCalledWith("expenses");
    expect(updateTag).toHaveBeenCalledWith(FINANCE_TAG);
  });

  it("says when somebody marked it already, or the month is no month", async () => {
    use(waiting(), kinds());
    expect((await settleMonth("poultry", "2026-12", 1)).message).toContain(
      "Gà vịt tháng 12/2026 không còn khoản nào",
    );
    use();
    expect((await settleMonth("garden", "2026-13", 1)).message).toBe(
      "Tháng không hợp lệ.",
    );
    expect(server.from).not.toHaveBeenCalled();
  });

  it("shows what went wrong when the database refuses", async () => {
    use(
      waiting(),
      kinds(),
      there(OWED),
      there(SETTLED),
      fakeQuery({ data: null, error: { message: "đứt" } }),
    );
    const state = await settleMonth("garden", "2026-12", 90_000);
    expect(state.ok).toBeUndefined();
    expect(state.message).toBeTruthy();
    expect(updateTag).not.toHaveBeenCalled();
  });
});
