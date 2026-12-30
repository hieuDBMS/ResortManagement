// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createDatabase } from "./database";

/** What an edit of an income may and may not change (FR-F06, NFR-07). */

let database: Awaited<ReturnType<typeof createDatabase>>;
let manager: string;
let second: string;
let receptionist: string;

type Row = {
  id: string;
  number: string;
  amount: number;
  description: string;
  income_date: string;
  created_by: string;
  created_at: string;
  version: string;
};
/** The version as text, the way the API sends it: with microseconds. */
const COLUMNS =
  "id, number, amount, description, income_date::text, created_by, created_at::text, updated_at::text as version";

beforeAll(async () => {
  database = await createDatabase();
  manager = await database.createUser("quan-ly", "manager");
  second = await database.createUser("quan-ly-2", "manager");
  receptionist = await database.createUser("le-tan", "receptionist");
}, 60_000);
afterAll(() => database.db.close());

const add = async (amount = 1_000_000) =>
  (
    await database.as<Row>(
      manager,
      `insert into public.incomes
        (income_date, category_id, amount, payment_method_id, account_id, description)
      select '2026-12-17', c.id, $1, m.id, m.default_account_id, 'Phòng 101'
        from public.income_categories c, public.payment_methods m
        where c.name = 'Tiền phòng' and m.code = 'CASH'
      returning ${COLUMNS}`,
      [amount],
    )
  )[0];
/** The statement of saveIncome: only over the version that was on screen. */
const edit = (user: string, row: Row, set: string, version = row.version) =>
  database.as<Row>(
    user,
    `update public.incomes set ${set}
      where id = $1 and voided_at is null and updated_at = $2 returning ${COLUMNS}`,
    [row.id, version],
  );
const read = async (id: string) =>
  (
    await database.db.query<Row>(
      `select ${COLUMNS} from public.incomes where id = $1`,
      [id],
    )
  ).rows[0];
const balance = async (name: string) =>
  Number(
    (
      await database.db.query<{ balance: number }>(
        "select balance from public.money_account_balances where name = $1",
        [name],
      )
    ).rows[0].balance,
  );

describe("editing an income in the database", () => {
  it("keeps the number and who made it, also in another month", async () => {
    const row = await add();
    const [saved] = await edit(
      second,
      row,
      `amount = 1200000, income_date = '2026-11-30', number = 'PT-9999-0001', created_by = '${second}'`,
    );
    expect(saved).toMatchObject({
      number: row.number,
      created_by: manager,
      created_at: row.created_at,
      amount: 1_200_000,
      income_date: "2026-11-30",
    });
    expect(saved.version).not.toBe(row.version);
  });

  it("refuses to overwrite a newer edit", async () => {
    const row = await add();
    expect(await edit(manager, row, "amount = 900000")).toHaveLength(1);
    expect(await edit(second, row, "description = 'Cũ'")).toHaveLength(0);
    expect(await read(row.id)).toMatchObject({
      amount: 900_000,
      description: "Phòng 101",
    });
  });

  it("changes that one record only, and logs the old values", async () => {
    const other = await add(5_000);
    const row = await add();
    await edit(second, row, "amount = 1500000");
    expect(await read(other.id)).toEqual(other);
    const { rows } = await database.db.query(
      `select action, actor, (old_data ->> 'amount')::int as old, (new_data ->> 'amount')::int as new
        from public.audit_log where row_id = $1 and action = 'update'`,
      [row.id],
    );
    expect(rows).toEqual([
      { action: "update", actor: second, old: 1_000_000, new: 1_500_000 },
    ]);
  });

  it("moves the money when the fund changes", async () => {
    const row = await add(300_000);
    const cash = await balance("Quỹ tiền mặt lễ tân");
    const bank = await balance("Tài khoản ngân hàng");
    await edit(
      manager,
      row,
      `amount = 250000, account_id = (select id from public.money_accounts where name = 'Tài khoản ngân hàng')`,
    );
    expect(await balance("Quỹ tiền mặt lễ tân")).toBe(cash - 300_000);
    expect(await balance("Tài khoản ngân hàng")).toBe(bank + 250_000);
  });

  it("is refused for a receptionist, a bad amount and a cancelled income", async () => {
    const row = await add();
    expect(await edit(receptionist, row, "amount = 1")).toHaveLength(0);
    await expect(edit(manager, row, "amount = 0")).rejects.toThrow(/check/);
    await expect(edit(manager, row, "description = ' '")).rejects.toThrow();
    expect(await read(row.id)).toEqual(row);

    const [voided] = await edit(manager, row, "void_reason = 'Thu nhầm'");
    expect(await edit(manager, voided, "amount = 1")).toHaveLength(0);
  });
});

describe("sources of income (FR-F24)", () => {
  type Source = { id: string; name: string; is_active: boolean };
  const addSource = (user: string, name: string) =>
    database.as<Source>(
      user,
      "insert into public.income_categories (name, sort_order) values ($1, 5) returning *",
      [name],
    );
  const change = (user: string, id: string, set: string) =>
    database.as<Source>(
      user,
      `update public.income_categories set ${set} where id = $1 returning *`,
      [id],
    );
  const entryOf = async (id: string) =>
    (
      await database.as<{ category: string; amount: number }>(
        manager,
        "select category, amount::int from public.finance_entries where id = $1",
        [id],
      )
    )[0];

  it("are added, renamed and hidden by a manager; older incomes follow", async () => {
    const [shrimp] = await addSource(manager, "Bán tôm");
    expect(shrimp.is_active).toBe(true);
    const row = await add(9_000_000);
    await edit(manager, row, `category_id = '${shrimp.id}'`);
    expect(await entryOf(row.id)).toEqual({
      category: "Bán tôm",
      amount: 9_000_000,
    });

    await change(second, shrimp.id, "name = 'Bán tôm sú', is_active = false");
    // Out of use, but nothing is lost.
    expect(await entryOf(row.id)).toEqual({
      category: "Bán tôm sú",
      amount: 9_000_000,
    });
    await expect(addSource(manager, "Bán tôm sú")).rejects.toThrow(/unique/);
  });

  it("are left alone by everybody else, and never deleted", async () => {
    const [rice] = await addSource(manager, "Bán lúa");
    await expect(addSource(receptionist, "Bán cá")).rejects.toThrow(
      /row-level security/,
    );
    expect(await change(receptionist, rice.id, "name = 'X'")).toHaveLength(0);
    const gone = await database
      .as(
        manager,
        "delete from public.income_categories where id = $1 returning id",
        [rice.id],
      )
      .catch(() => []);
    expect(gone).toHaveLength(0);
    expect(await change(manager, rice.id, "is_active = true")).toHaveLength(1);
  });
});

describe("what was sold with an income (FR-F25)", () => {
  type Item = {
    name: string;
    quantity: number;
    unit: string;
    unit_price: number;
  };
  type Total = {
    source: string;
    name: string;
    unit: string;
    quantity: number;
    amount: number;
    times: number;
  };
  const item = (
    name: string,
    quantity: number,
    unit_price: number,
    unit = "",
  ): Item => ({ name, quantity, unit, unit_price });
  const sell = async (
    items: Item[] | string,
    amount: number,
    { day = "2025-06-10", source = "Nhà hàng" } = {},
  ) =>
    (
      await database.as<Row & { items: Item[] }>(
        manager,
        `insert into public.incomes
          (income_date, category_id, amount, items, payment_method_id, account_id, description)
        select $1, c.id, $2, $3::jsonb, m.id, m.default_account_id, 'Bán hàng'
          from public.income_categories c, public.payment_methods m
          where c.name = $4 and m.code = 'CASH'
        returning ${COLUMNS}, items`,
        [
          day,
          amount,
          typeof items === "string" ? items : JSON.stringify(items),
          source,
        ],
      )
    )[0];
  const totals = (
    user: string | null,
    from = "2025-06-01",
    to = "2025-06-30",
  ) =>
    database.as<Total>(
      user,
      `select source, name, unit, quantity::float8, amount::float8, times::int
        from public.sold_item_totals($1, $2)`,
      [from, to],
    );

  // The second bill given for this requirement, with an iced tea for free.
  const BILL = [
    item("Lẩu cá lăng", 1, 550_000),
    item("Cơm chiên tỏi trứng", 2, 90_000),
    item("Sườn kho tiêu", 1, 180_000),
    item("Cá lăng kho tộ", 1, 280_000),
    item("Bò xào ớt chuông", 1, 220_000),
    item("Trà đá", 1, 0),
    item("Cafe đá", 2, 30_000),
  ];

  it("adds up to the amount, or the income is refused", async () => {
    expect((await sell(BILL, 1_470_000)).items).toEqual(BILL);
    const refused = expect.objectContaining({
      message: expect.stringContaining("incomes_items_match_amount"),
    });
    await expect(sell(BILL, 1_470_001)).rejects.toEqual(refused);
    await expect(sell("{}", 1)).rejects.toEqual(refused);
    await expect(sell([item(" ", 1, 5)], 5)).rejects.toEqual(refused);

    const row = await add();
    await expect(
      edit(manager, row, `items = '${JSON.stringify(BILL)}'`),
    ).rejects.toEqual(refused);
    const [saved] = await edit(
      manager,
      row,
      `amount = 1470000, items = '${JSON.stringify(BILL)}'`,
    );
    expect(saved.amount).toBe(1_470_000);
  });

  it("is added up by source, name and unit, without cancelled incomes", async () => {
    const day = { day: "2025-07-01" };
    await sell(
      [item("Trà đá", 2, 5_000), item("Giảm giá", 1, -3_000)],
      7_000,
      day,
    );
    await sell([item(" Trà đá", 1.5, 4_001)], 6_002, day);
    await sell([item("Tôm", 2, 90_000)], 180_000, day);
    await database.as(
      manager,
      "insert into public.income_categories (name) values ('Bán hải sản')",
    );
    await sell([item("Tôm", 30.5, 180_000, "kg")], 5_490_000, {
      ...day,
      source: "Bán hải sản",
    });
    await sell([item("Trà đá", 9, 5_000)], 45_000, { day: "2025-07-02" });
    const wrong = await sell([item("Trà đá", 7, 5_000)], 35_000, day);
    await edit(manager, wrong, "void_reason = 'Ghi nhầm'");

    const sold = await totals(manager, "2025-07-01", "2025-07-01");
    expect(
      sold
        .map((t) => [t.source, t.name, t.unit, t.quantity, t.amount, t.times])
        .sort(([, , , , a], [, , , , b]) => Number(b) - Number(a)),
    ).toEqual([
      ["Bán hải sản", "Tôm", "kg", 30.5, 5_490_000, 1],
      ["Nhà hàng", "Tôm", "", 2, 180_000, 1],
      ["Nhà hàng", "Trà đá", "", 3.5, 16_002, 2],
      ["Nhà hàng", "Giảm giá", "", 1, -3_000, 1],
    ]);
  });

  it("is only added up for people who may read incomes", async () => {
    await sell([item("Phở", 1, 50_000)], 50_000, { day: "2025-08-01" });
    const of = (user: string | null) =>
      totals(user, "2025-08-01", "2025-08-31");
    expect(await of(manager)).toHaveLength(1);
    const director = await database.createUser("giam-doc", "director");
    expect(await of(director)).toHaveLength(1);
    const cleaner = await database.createUser("buong-phong", "housekeeping");
    expect(await of(cleaner)).toEqual([]);
    await expect(of(null)).rejects.toThrow(/permission denied/);
  });

  it("leaves every income that is there already as it is", async () => {
    // Back to the day before the migration, with incomes in the table.
    await database.db.exec(`
      drop function public.sold_item_totals(date, date, public.finance_book);
      alter table public.incomes drop column items;`);
    await database.db.exec("delete from public.incomes where amount = 1470000");
    const snapshot = async () => ({
      incomes: (
        await database.db.query(
          `select to_jsonb(i) - 'items' as row from public.incomes i order by id`,
        )
      ).rows,
      cash: await balance("Quỹ tiền mặt lễ tân"),
      log: (
        await database.db.query(
          "select count(*)::int as n from public.audit_log",
        )
      ).rows,
    });
    const before = await snapshot();
    expect(before.incomes.length).toBeGreaterThan(5);

    await database.db.exec(
      readFileSync(
        join(
          process.cwd(),
          "supabase/migrations/20261224000000_income_items.sql",
        ),
        "utf8",
      ),
    );

    // Not even the time of the last change: an open form can still be saved.
    expect(await snapshot()).toEqual(before);
    const { rows } = await database.db.query(
      "select distinct items from public.incomes",
    );
    expect(rows).toEqual([{ items: [] }]);
  });
});
