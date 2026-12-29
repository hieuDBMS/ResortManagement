import { describe, expect, it, vi } from "vitest";

import { fakeClient, fakeQuery } from "@/test/fake-supabase";

vi.mock("server-only", () => ({}));

const { listOwed, listSoldItems, loadEntries, loadFundBook, loadSoldTotals } =
  await import("@/lib/finance/queries");

const rows = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: String(i), amount: "1000" }));

/** Client that answers one page per request, as PostgREST does. */
function client(
  pages: Array<{ rows: number; error?: { code?: string; message: string } }>,
) {
  const count = pages.reduce((sum, page) => sum + page.rows, 0);
  const queries = pages.map((page) =>
    fakeQuery({
      data: page.error ? null : rows(page.rows),
      error: page.error ?? null,
      count,
    }),
  );
  return { queries, client: fakeClient({ queries }) };
}

const load = (fake: ReturnType<typeof client>) =>
  loadEntries(
    fake.client as unknown as Parameters<typeof loadEntries>[0],
    "2026-01-01",
    "2026-12-31",
  );
const ranges = (fake: ReturnType<typeof client>) =>
  fake.queries.map((q) => q.calls.find(([name]) => name === "range")?.slice(1));

describe("reading more rows than one request returns", () => {
  it("asks once when everything fits", async () => {
    const fake = client([{ rows: 3 }]);
    expect((await load(fake)).data).toHaveLength(3);
    expect(fake.client.from).toHaveBeenCalledTimes(1);
  });

  it("reads every page", async () => {
    const fake = client([{ rows: 1000 }, { rows: 1000 }, { rows: 5 }]);
    const result = await load(fake);
    expect(result.data).toHaveLength(2005);
    expect(result.data![0].amount).toBe(1000);
    expect(ranges(fake)).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("follows a lower limit of the project", async () => {
    const fake = client([{ rows: 500 }, { rows: 200 }]);
    expect((await load(fake)).data).toHaveLength(700);
    expect(ranges(fake)[1]).toEqual([500, 999]);
  });

  it("fails as a whole when one page fails", async () => {
    const fake = client([
      { rows: 1000 },
      { rows: 10, error: { code: "57014", message: "timeout" } },
    ]);
    const result = await load(fake);
    expect(result.data).toBeNull();
    expect(result.error).toContain("timeout");
  });
});

describe("what was sold (FR-F25)", () => {
  type Client = Parameters<typeof listSoldItems>[0];

  it("finds the items of an income by its id, without cancelled ones", async () => {
    const items = [{ name: "Tôm", quantity: 2, unit: "kg", unit_price: 9 }];
    const query = fakeQuery({ data: [{ id: "a", items }], count: 1 });
    const client = fakeClient({ queries: [query] });
    const result = await listSoldItems(
      client as unknown as Client,
      "2026-12-01",
      "2026-12-31",
    );
    expect(result.data).toEqual({ a: items });
    expect(query.calls).toContainEqual(["is", "voided_at", null]);
    expect(query.calls).toContainEqual(["neq", "items", "[]"]);
  });

  it("reads the sums as numbers", async () => {
    const row = { source: "Nhà hàng", name: "Trà đá", unit: "" };
    const client = fakeClient({
      rpc: {
        sold_item_totals: {
          data: [{ ...row, quantity: "2.5", amount: "5000", times: 2 }],
          count: 1,
        },
      },
    });
    const result = await loadSoldTotals(
      client as unknown as Client,
      "2026-12-01",
      "2026-12-31",
    );
    expect(result.data).toEqual([
      { ...row, quantity: 2.5, amount: 5000, times: 2 },
    ]);
    expect(client.rpc).toHaveBeenCalledWith(
      "sold_item_totals",
      { p_from: "2026-12-01", p_to: "2026-12-31" },
      { get: true, count: "exact" },
    );
  });
});

describe("what the boss pays back (FR-F30)", () => {
  it("is no fund: it is in no balance", async () => {
    const accounts = ["Quỹ tiền mặt", "Sếp trả cuối tháng", "Sếp đã trả"];
    const fake = fakeClient({
      queries: [
        fakeQuery({ data: accounts.map((name) => ({ name, balance: 5 })) }),
        fakeQuery({ data: [] }),
        fakeQuery({ data: [], count: 0 }),
      ],
    });
    const { data } = await loadFundBook(fake as never);
    expect(data!.balances.map(({ name }) => name)).toEqual(["Quỹ tiền mặt"]);
  });

  it("reads every month, with whole amounts", async () => {
    const query = fakeQuery({
      data: [
        {
          id: "1",
          entry_date: "2026-11-30",
          department: "Vườn",
          amount: "70000",
        },
      ],
      count: 1,
    });
    const { data } = await listOwed(fakeClient({ queries: [query] }) as never);
    expect(data).toEqual([
      { entry_date: "2026-11-30", department: "Vườn", amount: 70_000 },
    ]);
    expect(query.calls).toContainEqual(["eq", "account", "Sếp trả cuối tháng"]);
    expect(query.calls).toContainEqual(["eq", "kind", "expense"]);
  });
});

describe("the money in the funds (FR-F31)", () => {
  const fund = (id: string, kind: string, balance: number) => ({
    id,
    kind,
    balance,
    name: id,
    is_active: true,
    opening_balance: 0,
    total_in: 0,
    total_out: 0,
  });
  const paid = { kind: "expense", entry_date: "2026-12-05", number: "PC-1" };

  it("reads every cash entry and lets the bank pay what the cash cannot", async () => {
    const entries = fakeQuery({
      data: [{ ...paid, id: "a", account_id: "till", amount: "300" }],
      count: 1,
    });
    const methods = fakeQuery({
      data: [{ name: "Chuyển khoản", default_account_id: "bank" }],
    });
    const fake = fakeClient({
      queries: [
        fakeQuery({
          data: [fund("till", "cash", -300), fund("bank", "bank", 900)],
        }),
        methods,
        entries,
      ],
    });
    const { data } = await loadFundBook(fake as never);
    expect(data).toMatchObject({
      instead: ["a"],
      bank: { id: "bank", method: "Chuyển khoản" },
      balances: [
        { id: "till", balance: 0, short: 0 },
        { id: "bank", balance: 600, short: 0 },
      ],
    });
    expect(entries.calls).toContainEqual(["in", "account_id", ["till"]]);
  });

  it("fails as a whole when one part cannot be read", async () => {
    const bad = { error: { code: "42501", message: "denied" } };
    for (const failing of [0, 1, 2]) {
      const queries = [0, 1, 2].map((i) =>
        fakeQuery(i === failing ? bad : { data: [], count: 0 }),
      );
      const result = await loadFundBook(fakeClient({ queries }) as never);
      expect(result.data).toBeNull();
      expect(result.error).toContain("denied");
    }
  });
});
