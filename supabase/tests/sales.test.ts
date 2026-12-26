// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createDatabase } from "./database";

/** Goods sold on a bill leave the stock with it (FR-I15, ADR 0027). */

let database: Awaited<ReturnType<typeof createDatabase>>;
let manager: string;
let receptionist: string;
let housekeeping: string;
let main: string;
let bar: string;
let today: string;
let beer: string;
let water: string;
let count = 0;

type Line = { item_id: string; quantity: number };
type Doc = {
  id: string;
  number: string;
  doc_date: string;
  reason: string;
  note: string;
  void_reason: string | null;
  warehouse_id: string;
  income_id: string | null;
};

const one = async <T>(sql: string, params: unknown[] = [], user = manager) =>
  (await database.as<T>(user, sql, params))[0];

const day = (offset: number) =>
  new Date(Date.parse(`${today}T00:00:00Z`) + offset * 86_400_000)
    .toISOString()
    .slice(0, 10);

beforeAll(async () => {
  database = await createDatabase();
  manager = await database.createUser("quan-ly", "manager");
  receptionist = await database.createUser("le-tan", "receptionist");
  housekeeping = await database.createUser("buong", "housekeeping");
  const warehouse = async (name: string) =>
    (
      await one<{ id: string }>(
        "select id from public.warehouses where name = $1",
        [name],
      )
    ).id;
  main = await warehouse("Kho tổng");
  bar = await warehouse("Kho quầy bar");
  today = (
    await one<{ d: string }>(
      "select (now() at time zone 'Asia/Ho_Chi_Minh')::date::text as d",
    )
  ).d;
}, 60_000);
afterAll(() => database.db.close());

async function newItem(name: string) {
  count += 1;
  const { id } = await one<{ id: string }>(
    `insert into public.items (name, base_unit, units, category_id)
    values ($1, 'lon', '[{"name": "thùng", "factor": 24}]',
      (select id from public.item_categories where name = 'Đồ uống'))
    returning id`,
    [`${name} ${count}`],
  );
  return id;
}

const receive = (
  item: string,
  quantity: number,
  date = day(-5),
  warehouse = main,
) =>
  one("select public.post_stock_document($1)", [
    JSON.stringify({
      type: "receipt",
      reason: "purchase",
      doc_date: date,
      warehouse_id: warehouse,
      lines: [
        { item_id: item, unit: "lon", quantity, amount: quantity * 10_000 },
      ],
    }),
  ]);

const sell = async (date = today) =>
  one<{ id: string; number: string }>(
    `insert into public.incomes
      (income_date, category_id, amount, payment_method_id, account_id, description)
    select $1, c.id, 100000, m.id, m.default_account_id, 'Bàn 3'
      from public.income_categories c, public.payment_methods m
      where c.name = 'Nhà hàng' and m.code = 'CASH'
    returning id, number`,
    [date],
  );

const take = async (income: string, lines: Line[], user = manager) =>
  (
    await one<{ r: { id: string; number: string } | null }>(
      "select public.set_income_stock($1, $2) as r",
      [income, JSON.stringify(lines)],
      user,
    )
  ).r;

const left = async (item: string, warehouse = main) =>
  Number(
    (
      await one<{ q: string }>(
        `select coalesce(sum(quantity), 0) as q from public.stock_balances
          where item_id = $1 and warehouse_id = $2`,
        [item, warehouse],
      )
    ).q,
  );

const documents = (income: string) =>
  database.as<Doc>(
    manager,
    `select id, number, doc_date::text, reason, note, void_reason, warehouse_id, income_id
      from public.stock_documents where income_id = $1 order by created_at, number`,
    [income],
  );

beforeEach(async () => {
  beer = await newItem("Bia");
  water = await newItem("Nước suối");
  await receive(beer, 24);
  await receive(water, 10);
});

describe("set_income_stock", () => {
  it("takes the goods of a bill once, on the day of the bill", async () => {
    const income = await sell(day(-1));
    const doc = await take(income.id, [
      { item_id: beer, quantity: 6 },
      { item_id: water, quantity: 2 },
      // Written on two lines of the bill.
      { item_id: beer, quantity: 1 },
    ]);
    expect(await left(beer)).toBe(17);
    expect(await left(water)).toBe(8);
    // Sent again: the same document, and nothing more leaves.
    expect(
      await take(income.id, [
        { item_id: water, quantity: 2 },
        { item_id: beer, quantity: 7 },
      ]),
    ).toEqual(doc);
    expect(await left(beer)).toBe(17);
    expect(await documents(income.id)).toEqual([
      expect.objectContaining({
        id: doc!.id,
        doc_date: day(-1),
        reason: "sale",
        note: `Bán hàng, khoản thu ${income.number}`,
        warehouse_id: main,
        void_reason: null,
      }),
    ]);
  });

  it("follows an edited bill, and gives everything back when nothing is left on it", async () => {
    const income = await sell();
    const first = await take(income.id, [{ item_id: beer, quantity: 6 }]);
    const second = await take(income.id, [
      { item_id: beer, quantity: 2 },
      { item_id: water, quantity: 1 },
    ]);
    expect(second!.id).not.toBe(first!.id);
    expect(await left(beer)).toBe(22);
    expect(await left(water)).toBe(9);
    const versions = await documents(income.id);
    expect(versions.map((doc) => doc.void_reason)).toEqual([
      `Đã sửa, thay bằng phiếu ${second!.number}`,
      null,
    ]);

    expect(await take(income.id, [])).toBeNull();
    expect(await left(beer)).toBe(24);
    expect(await left(water)).toBe(10);
    // Nothing to take back twice.
    expect(await take(income.id, [])).toBeNull();
  });

  it("moves along with the date of the bill", async () => {
    const income = await sell(day(-1));
    await take(income.id, [{ item_id: beer, quantity: 6 }]);
    await database.as(
      manager,
      "update public.incomes set income_date = $2 where id = $1",
      [income.id, day(-3)],
    );
    await take(income.id, [{ item_id: beer, quantity: 6 }]);
    const [, current] = await documents(income.id);
    expect(current).toMatchObject({ doc_date: day(-3), void_reason: null });
    expect(await left(beer)).toBe(18);
  });

  it("takes all or nothing, and leaves the document of before as it was", async () => {
    const income = await sell();
    await expect(
      take(income.id, [
        { item_id: beer, quantity: 6 },
        { item_id: water, quantity: 11 },
      ]),
    ).rejects.toThrow(/chỉ còn 10 lon/);
    expect(await left(beer)).toBe(24);
    expect(await documents(income.id)).toEqual([]);

    await take(income.id, [{ item_id: water, quantity: 4 }]);
    await expect(
      take(income.id, [{ item_id: water, quantity: 11 }]),
    ).rejects.toThrow(/không đủ/);
    expect(await left(water)).toBe(6);
  });

  it("refuses a day on which the goods were not there yet", async () => {
    const income = await sell(day(-9));
    await expect(
      take(income.id, [{ item_id: beer, quantity: 1 }]),
    ).rejects.toThrow(/Không đủ hàng/);
  });

  it("uses the warehouse that was chosen, and keeps it for a bill edited later", async () => {
    await receive(beer, 5, day(-5), bar);
    const setWarehouse = (id: string | null) =>
      database.as(
        manager,
        "update public.app_settings set sale_warehouse_id = $1 where id = 1",
        [id],
      );
    const income = await sell();
    await setWarehouse(bar);
    await take(income.id, [{ item_id: beer, quantity: 2 }]);
    expect(await left(beer, bar)).toBe(3);
    await setWarehouse(main);
    await take(income.id, [{ item_id: beer, quantity: 3 }]);
    expect(await left(beer, bar)).toBe(2);
    expect(await left(beer)).toBe(24);
    await setWarehouse(null);
  });

  it("is for managers only", async () => {
    const income = await sell();
    for (const user of [receptionist, housekeeping]) {
      await expect(
        take(income.id, [{ item_id: beer, quantity: 1 }], user),
      ).rejects.toThrow(/Chỉ quản lý/);
    }
  });

  it("says when the income is gone", async () => {
    await expect(
      take("00000000-0000-4000-8000-000000000000", [
        { item_id: beer, quantity: 1 },
      ]),
    ).rejects.toThrow(/vừa bị xóa/);
  });
});

describe("the document of a sale", () => {
  it("puts the goods back when the income is deleted, and stays as a deleted one", async () => {
    const income = await sell();
    const doc = await take(income.id, [{ item_id: beer, quantity: 6 }]);
    await database.as(manager, "delete from public.incomes where id = $1", [
      income.id,
    ]);
    expect(await left(beer)).toBe(24);
    expect(
      await one<Doc>(
        "select void_reason, income_id from public.stock_documents where id = $1",
        [doc!.id],
      ),
    ).toEqual({
      void_reason: `Đã xóa khoản thu ${income.number}`,
      income_id: null,
    });
  });

  it("can be deleted in the stock, and taken again afterwards", async () => {
    const income = await sell();
    const doc = await take(income.id, [{ item_id: beer, quantity: 6 }]);
    await database.as(
      manager,
      "select public.void_stock_document($1, 'Tặng khách')",
      [doc!.id],
    );
    expect(await left(beer)).toBe(24);
    await take(income.id, [{ item_id: beer, quantity: 6 }]);
    expect(await left(beer)).toBe(18);
    // Gone with its goods already back: deleting the income returns only the live ones.
    await database.as(manager, "delete from public.incomes where id = $1", [
      income.id,
    ]);
    expect(await left(beer)).toBe(24);
  });

  it("belongs to the same bill after somebody edits it", async () => {
    const income = await sell();
    const doc = await take(income.id, [{ item_id: beer, quantity: 6 }]);
    await one("select public.post_stock_document($1)", [
      JSON.stringify({
        type: "issue",
        reason: "sale",
        replaces: doc!.id,
        doc_date: today,
        warehouse_id: main,
        lines: [{ item_id: beer, quantity: 4 }],
      }),
    ]);
    const live = (await documents(income.id)).filter((d) => !d.void_reason);
    expect(live).toHaveLength(1);
    expect(await left(beer)).toBe(20);
    await take(income.id, [{ item_id: beer, quantity: 6 }]);
    expect(await left(beer)).toBe(18);
  });

  it("counts as goods that went out, under its own reason", async () => {
    const income = await sell();
    await take(income.id, [{ item_id: beer, quantity: 6 }]);
    const row = await one<{ opening: string; out: string; closing: string }>(
      `select opening_quantity as opening, out_quantity as out, closing_quantity as closing
        from public.stock_report($1, $1) where item_id = $2`,
      [today, beer],
    );
    expect(Object.values(row).map(Number)).toEqual([24, 6, 18]);
    const usage = await database.as<{ reason: string; value: number }>(
      manager,
      "select reason, value from public.stock_usage($1, $1)",
      [today],
    );
    expect(usage.map(({ reason }) => reason)).toContain("sale");
  });
});

describe("sale_items", () => {
  const link = (user: string, key: string, item: string | null) =>
    database.as(
      user,
      `insert into public.sale_items (key, name, unit, item_id, quantity)
      values ($1, 'Bia', 'lon', $2, 1)`,
      [key, item],
    );

  it("is written by managers and read by whoever reads finance", async () => {
    await link(manager, "bia\nlon", beer);
    await expect(link(receptionist, "bia\nthùng", beer)).rejects.toThrow(
      /row-level security/,
    );
    const names = (user: string) =>
      database.as(user, "select name from public.sale_items");
    expect(await names(receptionist)).toHaveLength(1);
    expect(await names(housekeeping)).toHaveLength(0);
  });

  it("does not keep an item from being deleted while it is unused", async () => {
    const unused = await newItem("Bia thử");
    await link(manager, "bia thử\nlon", unused);
    await database.as(manager, "delete from public.items where id = $1", [
      unused,
    ]);
    expect(
      await database.as(
        manager,
        "select 1 from public.sale_items where key = $1",
        ["bia thử\nlon"],
      ),
    ).toEqual([]);
  });
});
