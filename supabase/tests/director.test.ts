// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createDatabase } from "./database";

/** A director reads everything, decides on purchases, writes nothing else (FR-A09). */

let database: Awaited<ReturnType<typeof createDatabase>>;
let manager: string;
let director: string;
let staff: string;
let guest: string;

const ITEMS = JSON.stringify([
  {
    name: "Khăn tắm",
    quantity: 2,
    unit: "cái",
    unit_price: 85_000,
    url: null,
    image_url: null,
    note: "",
  },
]);
const READABLE = [
  "profiles",
  "app_settings",
  "departments",
  "money_accounts",
  "payment_methods",
  "income_categories",
  "expense_categories",
  "incomes",
  "expenses",
  "finance_entries",
  "money_account_balances",
  "warehouses",
  "item_categories",
  "items",
  "suppliers",
  "stock_documents",
  "stock_document_lines",
  "stock_movements",
  "purchase_requests",
  "employees",
  "attendance_codes",
  "holidays",
  "attendance_days",
  "attendance_periods",
  "payroll_rules",
  "employee_pay",
];
type Row = { id: string; status: string; decided_by_name: string | null };

beforeAll(async () => {
  database = await createDatabase();
  manager = await database.createUser("quan-ly", "manager");
  director = await database.createUser("sep", "director");
  staff = await database.createUser("buong", "housekeeping");
  guest = await database.createUser("khach", "guest");
  // Something to read in the tables that only managers saw until now.
  await database.db.exec(`
    insert into public.employees (full_name, department_id, start_date)
      select 'Lan', id, '2026-11-01' from public.departments limit 1;
    insert into public.employee_pay (employee_id, from_month, monthly_salary)
      select id, '2026-11-01', 9000000 from public.employees;
    insert into public.holidays (day, name) values ('2026-09-02', 'Quốc khánh');
  `);
}, 60_000);
afterAll(() => database.db.close());

const count = async (user: string, table: string) =>
  (
    await database.as<{ n: number }>(
      user,
      `select count(*)::int as n from public.${table}`,
    )
  )[0].n;
const add = async (user: string) =>
  (
    await database.as<Row>(
      user,
      "insert into public.purchase_requests (title, items) values ('Mua khăn', $1) returning *",
      [ITEMS],
    )
  )[0];
const update = (user: string, id: string, set: string) =>
  database.as<Row>(
    user,
    `update public.purchase_requests set ${set} where id = $1 returning *`,
    [id],
  );

describe("reading", () => {
  it("sees every row that a manager sees", async () => {
    await add(staff);
    for (const table of READABLE) {
      expect(await count(director, table), table).toBe(
        await count(manager, table),
      );
    }
    for (const table of ["employees", "employee_pay", "holidays"]) {
      expect(await count(director, table), table).toBeGreaterThan(0);
      expect(await count(staff, table), table).toBe(0);
    }
    expect(await count(director, "profiles")).toBe(4);
    const [{ terms }] = await database.as<{ terms: { pay: object } }>(
      director,
      "select public.payroll_month('2026-11-01') as terms",
    );
    expect(Object.keys(terms.pay)).toHaveLength(1);
  });
});

describe("writing", () => {
  it("cannot change or delete a row of any table but its own profile", async () => {
    const { rows } = await database.db.query<{ name: string; column: string }>(`
      select c.table_name as name, min(c.column_name) as column
        from information_schema.columns c
        join information_schema.tables t using (table_schema, table_name)
        where c.table_schema = 'public' and t.table_type = 'BASE TABLE'
          and c.table_name not in ('profiles', 'purchase_requests')
        group by 1`);
    expect(rows.length).toBeGreaterThan(15);
    for (const { name, column } of rows) {
      for (const sql of [
        `update public.${name} set "${column}" = "${column}" returning 1`,
        `delete from public.${name} returning 1`,
      ]) {
        const touched = await database.as(director, sql).catch((error) => {
          expect(String(error), sql).toMatch(/permission denied/);
          return [];
        });
        expect(touched, sql).toHaveLength(0);
      }
    }
  });

  it.each([
    "insert into public.departments (code, name) values ('X', 'X')",
    "insert into public.holidays (day, name) values ('2026-01-01', 'Tết')",
    `insert into public.employees (full_name, department_id, start_date)
        select 'A', id, '2026-11-01' from public.departments limit 1`,
    `insert into public.purchase_requests (title, items) values ('A', '${ITEMS}')`,
  ])("cannot add: %s", async (sql) => {
    await expect(database.as(director, sql)).rejects.toThrow(
      /row-level security/,
    );
  });

  it.each([
    `select public.save_attendance('2026-11-01', '[]')`,
    `select public.close_attendance('2026-11-01')`,
    `select public.reopen_attendance('2026-11-01', 'x')`,
    `select public.post_stock_document('{"type": "receipt"}')`,
    `select public.void_stock_document(gen_random_uuid(), 'x', false)`,
  ])("cannot run: %s", async (sql) => {
    await expect(database.as(director, sql)).rejects.toMatchObject({
      code: "42501",
    });
  });

  it("cannot give anybody a role", async () => {
    const set = "update public.profiles set role = 'manager' where id = $1";
    await expect(database.as(director, set, [director])).rejects.toThrow(
      /cannot change your own role/,
    );
    expect(
      await database.as(director, `${set} returning id`, [guest]),
    ).toHaveLength(0);
  });
});

describe("purchase requests", () => {
  it("approves, takes back and rejects, under the director's name", async () => {
    const { id } = await add(staff);
    expect(
      (await update(director, id, "status = 'approved'"))[0],
    ).toMatchObject({ status: "approved", decided_by_name: "sep@example.com" });
    expect((await update(director, id, "status = 'pending'"))[0].status).toBe(
      "pending",
    );
    const [rejected] = await update(
      director,
      id,
      "status = 'rejected', decision_note = 'Đắt'",
    );
    expect(rejected.status).toBe("rejected");
  });

  it("does not touch the content, and does not delete", async () => {
    const { id } = await add(staff);
    for (const set of [
      "title = 'Khác'",
      "needed_by = '2026-12-31'",
      "items = jsonb_set(items, '{0,unit_price}', '1'), status = 'approved'",
    ]) {
      await expect(update(director, id, set)).rejects.toThrow(
        /không sửa nội dung/,
      );
    }
    expect(
      await database.as(
        director,
        "delete from public.purchase_requests where id = $1 returning id",
        [id],
      ),
    ).toHaveLength(0);
  });

  it("loses the rights over requests written in an earlier role", async () => {
    const promoted = await database.createUser("len-chuc", "receptionist");
    const { id } = await add(promoted);
    await database.db.query(
      "update public.profiles set role = 'director' where id = $1",
      [promoted],
    );
    await expect(update(promoted, id, "title = 'X'")).rejects.toThrow(
      /không sửa nội dung/,
    );
    expect(
      await database.as(
        promoted,
        "delete from public.purchase_requests where id = $1 returning id",
        [id],
      ),
    ).toHaveLength(0);
  });
});
