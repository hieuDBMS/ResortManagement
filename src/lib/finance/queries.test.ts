import { describe, expect, it, vi } from "vitest";

import { fakeClient, fakeQuery } from "@/test/fake-supabase";

vi.mock("server-only", () => ({}));

const {
  listOwed,
  listSoldItems,
  loadCatalogs,
  loadEntries,
  loadFundBook,
  loadSoldTotals,
} = await import("@/lib/finance/queries");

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
    "resort",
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

describe("what the forms of a book choose from (FR-F29)", () => {
  const FUNDS = [
    { id: "till", name: "Quỹ tiền mặt", kind: "cash", book: "resort" },
    { id: "sold", name: "Tiền bán cá", kind: "clearing", book: "fish" },
    { id: "owed", name: "Sếp trả cuối tháng", kind: "clearing", book: null },
  ];
  const catalogsOf = async (book: "resort" | "fish") => {
    const queries = [
      [{ id: "s", name: "Bán cá", is_active: true }],
      [{ id: "k", name: "Thức ăn cá" }],
      [{ id: "d", name: "Ao cá" }],
      ["cash", "bank", "ewallet"].map((kind) => ({
        id: kind,
        name: kind,
        kind,
        default_account_id: `resort-${kind}`,
      })),
      FUNDS,
    ].map((data) => fakeQuery({ data }));
    const client = fakeClient({ queries });
    const { data } = await loadCatalogs(
      client as unknown as Parameters<typeof loadCatalogs>[0],
      book,
    );
    return { data: data!, queries };
  };

  it("keeps the money of the fish out of the funds of the resort", async () => {
    const { data, queries } = await catalogsOf("fish");
    expect(data.accounts.map(({ id }) => id)).toEqual(["sold", "owed"]);
    // Cash or bank transfer, and either way it is the money of the fish.
    expect(
      data.paymentMethods.map((m) => [m.id, m.default_account_id]),
    ).toEqual([
      ["cash", "sold"],
      ["bank", "sold"],
    ]);
    // Everything but the ways of paying and the funds is asked for by book.
    expect(
      queries.map(({ calls }) =>
        calls.some((call) => call[0] === "eq" && call[1] === "book"),
      ),
    ).toEqual([true, true, true, false, false]);
  });

  it("leaves the resort's ways of paying as they are", async () => {
    const { data } = await catalogsOf("resort");
    expect(data.accounts.map(({ id }) => id)).toEqual(["till", "owed"]);
    expect(data.paymentMethods).toHaveLength(3);
    expect(data.paymentMethods[0].default_account_id).toBe("resort-cash");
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
      "resort",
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
      "resort",
      "2026-12-01",
      "2026-12-31",
    );
    expect(result.data).toEqual([
      { ...row, quantity: 2.5, amount: 5000, times: 2 },
    ]);
    expect(client.rpc).toHaveBeenCalledWith(
      "sold_item_totals",
      { p_from: "2026-12-01", p_to: "2026-12-31", p_book: "resort" },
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
          book: "resort",
        },
      ],
      count: 1,
    });
    const { data } = await listOwed(fakeClient({ queries: [query] }) as never);
    expect(data).toEqual([
      {
        entry_date: "2026-11-30",
        department: "Vườn",
        amount: 70_000,
        book: "resort",
      },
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
