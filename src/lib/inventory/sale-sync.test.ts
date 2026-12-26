import { describe, expect, it, vi } from "vitest";

import { takeSoldGoods } from "@/lib/inventory/sale-sync";
import { fakeClient, fakeQuery } from "@/test/fake-supabase";

vi.mock("server-only", () => ({}));

const TIGER = {
  id: "tiger",
  name: "Bia Tiger",
  base_unit: "lon",
  units: [{ name: "thùng", factor: 24 }],
  is_active: true,
};
const sold = (quantity: number, name = "Bia Tiger", unit = "") => ({
  name,
  quantity,
  unit,
  unit_price: 20_000,
});
const income = (id: string, items = [sold(2)]) => ({
  id,
  income_date: "2026-12-20",
  items,
});

/** The reads of loadSaleStock and then of the documents, in the order they start. */
function client({
  links = [] as unknown[],
  documents = [] as unknown[],
  from = "2026-12-01",
  error = null as unknown,
  choices = false,
} = {}) {
  const upsert = fakeQuery();
  const list = (data: unknown[]) => fakeQuery({ data, count: data.length });
  const server = fakeClient({
    queries: [
      ...(choices ? [upsert] : []),
      list([TIGER]),
      list([]),
      list(links),
      fakeQuery({ data: { sale_warehouse_id: null, sale_stock_from: from } }),
      fakeQuery({ data: [{ id: "main", name: "Kho chính" }] }),
      fakeQuery({ data: documents }),
    ],
    rpc: { set_income_stock: { data: { id: "d", number: "PX-1" }, error } },
  });
  return { server, upsert };
}
const run = (
  { server }: ReturnType<typeof client>,
  ...args: Parameters<typeof takeSoldGoods> extends [unknown, ...infer Rest]
    ? Rest
    : never
) => takeSoldGoods(server as never, ...args);

describe("takeSoldGoods (FR-I15)", () => {
  it("asks for the goods of a bill in the base unit", async () => {
    const fake = client();
    const bill = income("a", [sold(1, "Bia Tiger", "thùng"), sold(3)]);
    expect(await run(fake, [bill, income("b", [sold(1, "Cơm")])])).toEqual({
      goods: 1,
      settled: 1,
      failed: 0,
      problem: null,
    });
    expect(fake.server.rpc.mock.calls).toEqual([
      [
        "set_income_stock",
        { p_income: "a", p_lines: [{ item_id: "tiger", quantity: 27 }] },
      ],
    ]);
  });

  it("writes nothing when the goods left already, or before the start", async () => {
    const document = {
      id: "d",
      number: "PX-1",
      income_id: "a",
      doc_date: "2026-12-20",
      lines: [{ item_id: "tiger", quantity: 2 }],
    };
    for (const fake of [
      client({ documents: [document] }),
      client({ from: "2026-12-21" }),
    ]) {
      expect(await run(fake, [income("a")])).toMatchObject({ settled: 0 });
      expect(fake.server.rpc).not.toHaveBeenCalled();
    }
  });

  it("gives everything back when the list became empty", async () => {
    const fake = client({
      documents: [
        {
          id: "d",
          number: "PX-1",
          income_id: "a",
          doc_date: "2026-12-20",
          lines: [{ item_id: "tiger", quantity: 2 }],
        },
      ],
    });
    await run(fake, [income("a", [])]);
    expect(fake.server.rpc).toHaveBeenCalledWith("set_income_stock", {
      p_income: "a",
      p_lines: [],
    });
  });

  it("remembers the choices of the form and follows them at once", async () => {
    const choice = {
      key: "tiger\n",
      name: "Tiger",
      unit: "",
      item_id: "tiger",
      quantity: 1,
    };
    const fake = client({ choices: true });
    await run(fake, [income("a", [sold(4, "Tiger")])], [choice]);
    expect(fake.upsert.calls).toEqual([
      ["upsert", [choice], { onConflict: "key" }],
    ]);
    expect(fake.server.rpc.mock.calls[0]).toEqual([
      "set_income_stock",
      { p_income: "a", p_lines: [{ item_id: "tiger", quantity: 4 }] },
    ]);
  });

  it("goes on with the next bill and tells the first problem", async () => {
    const problem = 'Kho chính chỉ còn 1 "Bia Tiger", không đủ để xuất 2.';
    const fake = client({ error: { code: "P0001", message: problem } });
    expect(await run(fake, [income("a"), income("b")])).toEqual({
      goods: 0,
      settled: 0,
      failed: 2,
      problem,
    });
    expect(fake.server.rpc).toHaveBeenCalledTimes(2);
  });
});
