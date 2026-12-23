// @vitest-environment node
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
