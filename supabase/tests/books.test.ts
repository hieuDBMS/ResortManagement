// @vitest-environment node
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createDatabase } from "./database";

/** Every area has a money book of its own, and they never mix (FR-F29, ADR 0029, 0033). */

let database: Awaited<ReturnType<typeof createDatabase>>;
let manager: string;

beforeAll(async () => {
  database = await createDatabase();
  manager = await database.createUser("quan-ly", "manager");
}, 60_000);
afterAll(() => database.db.close());

const CASH = "Quỹ tiền mặt lễ tân";
const SOLD = "Tiền bán tôm, cá";
const OWED = "Sếp trả cuối tháng";

type Saved = { id: string; number: string };

const addIncome = async (
  source: string,
  fund: string,
  { amount = 1_000_000, items = "[]", db = database, user = manager } = {},
) =>
  (
    await db.as<Saved>(
      user,
      `insert into public.incomes
        (income_date, category_id, amount, items, payment_method_id, account_id, description)
      select '2026-12-30', c.id, $3, $4::jsonb, m.id, a.id, 'Bán hàng'
        from public.income_categories c, public.payment_methods m, public.money_accounts a
        where c.name = $1 and m.code = 'CASH' and a.name = $2
      returning id, number`,
      [source, fund, amount, items],
    )
  )[0];

const addExpense = async (
  [category, book]: [
    string,
    "resort" | "fish" | "garden" | "field" | "poultry",
  ],
  department: string,
  fund: string | null,
  amount = 200_000,
) =>
  (
    await database.as<Saved>(
      manager,
      `insert into public.expenses
        (expense_date, category_id, department_id, account_id, status, amount, description)
      select '2026-12-30', c.id, d.id, (select id from public.money_accounts where name = $4),
        (case when $4::text is null then 'draft' else 'paid' end)::public.expense_status,
        $5, 'Mua hàng'
        from public.expense_categories c, public.departments d
        where c.name = $1 and c.book = $2::public.finance_book and d.name = $3
      returning id, number`,
      [category, book, department, fund, amount],
    )
  )[0];

const balances = async (db = database, user = manager) =>
  Object.fromEntries(
    (
      await db.as<{ name: string; balance: string }>(
        user,
        "select name, balance from public.money_account_balances order by name",
      )
    ).map(({ name, balance }) => [name, Number(balance)]),
  );
const bookOf = async (id: string) =>
  (
    await database.as<{ book: string }>(
      manager,
      "select book from public.finance_entries where id = $1",
      [id],
    )
  )[0]?.book;

describe("the books", () => {
  it("keep the money of the fish out of every fund of the resort", async () => {
    const before = await balances();
    const sold = await addIncome("Bán cá", SOLD, { amount: 5_000_000 });
    const feed = await addExpense(
      ["Thức ăn tôm, cá", "fish"],
      "Ao tôm",
      SOLD,
      1_200_000,
    );
    const room = await addIncome("Tiền phòng", CASH, { amount: 700_000 });
    expect([
      await bookOf(sold.id),
      await bookOf(feed.id),
      await bookOf(room.id),
    ]).toEqual(["fish", "fish", "resort"]);
    expect(await balances()).toEqual({
      ...before,
      [SOLD]: before[SOLD] + 3_800_000,
      [CASH]: before[CASH] + 700_000,
    });
  });

  it("refuse a fund or a department of the other one", async () => {
    await expect(addIncome("Bán cá", CASH)).rejects.toThrow(
      /chọn nơi tiền vào, ra của cùng sổ/,
    );
    await expect(addIncome("Nhà hàng", SOLD)).rejects.toThrow(
      /chọn nơi tiền vào, ra của cùng sổ/,
    );
    await expect(
      addExpense(["Tôm, cá giống", "fish"], "Ao tôm", CASH),
    ).rejects.toThrow(/chọn nơi tiền vào, ra của cùng sổ/);
    await expect(
      addExpense(["Thực phẩm", "resort"], "Ao tôm", CASH),
    ).rejects.toThrow(/chọn bộ phận cùng sổ/);
    // Not paid yet: no fund, but the department is asked for all the same.
    await expect(
      addExpense(["Tôm, cá giống", "fish"], "Nhà hàng", null),
    ).rejects.toThrow(/chọn bộ phận cùng sổ/);
    expect(await addExpense(["Khác", "fish"], "Ao tôm", null)).toBeDefined();
    expect(await addExpense(["Khác", "resort"], "Spa", CASH)).toBeDefined();
  });

  it("keep the garden, the fields and the animals apart as well", async () => {
    const before = await balances();
    const fruit = await addIncome("Bán rau, trái cây", "Tiền bán nông sản");
    const rice = await addIncome("Bán lúa", "Tiền bán lúa");
    const eggs = await addIncome("Bán trứng vịt", "Tiền bán gà, vịt");
    const seeds = await addExpense(["Phân bón", "garden"], "Vườn", OWED);
    const plough = await addExpense(
      ["Thuê máy cày, máy gặt", "field"],
      "Ruộng",
      OWED,
    );
    const chicks = await addExpense(["Con giống", "poultry"], "Nuôi gà", OWED);
    expect(
      await Promise.all(
        [fruit, rice, eggs, seeds, plough, chicks].map(({ id }) => bookOf(id)),
      ),
    ).toEqual(["garden", "field", "poultry", "garden", "field", "poultry"]);
    expect(await balances()).toMatchObject({
      [CASH]: before[CASH],
      [SOLD]: before[SOLD],
    });
    await expect(addIncome("Bán lúa", SOLD)).rejects.toThrow(/cùng sổ/);
    await expect(
      addExpense(["Con giống", "poultry"], "Vườn", OWED),
    ).rejects.toThrow(/chọn bộ phận cùng sổ/);
    await expect(
      addExpense(["Phân bón", "garden"], "Vườn", CASH),
    ).rejects.toThrow(/chọn nơi tiền vào, ra của cùng sổ/);
    // Settled together below.
    await database.db.exec(
      `delete from public.expenses where id in ('${seeds.id}', '${plough.id}', '${chicks.id}')`,
    );
  });

  it("both write down what the boss pays back: it is one debt", async () => {
    const books = await Promise.all([
      addExpense(["Thức ăn tôm, cá", "fish"], "Ao tôm", OWED),
      addExpense(["Khác", "resort"], "Nhà hàng", OWED),
    ]);
    expect(await Promise.all(books.map(({ id }) => bookOf(id)))).toEqual([
      "fish",
      "resort",
    ]);
    // "Sếp đã trả" on the overview: every one of them at once (FR-F30).
    const settled = await database.as<Saved>(
      manager,
      `update public.expenses
          set account_id = (select id from public.money_accounts where name = 'Sếp đã trả')
        where account_id = (select id from public.money_accounts where name = $1)
        returning id, number`,
      [OWED],
    );
    expect(settled.map(({ id }) => id).sort()).toEqual(
      books.map(({ id }) => id).sort(),
    );
  });

  it("refuse an edit that would carry a record over", async () => {
    const room = await addIncome("Tiền phòng", CASH);
    const change = (set: string) =>
      database.as<Saved>(
        manager,
        `update public.incomes set ${set} where id = $1 returning id`,
        [room.id],
      );
    const fund = (name: string) =>
      `account_id = (select id from public.money_accounts where name = '${name}')`;
    const source = (name: string) =>
      `category_id = (select id from public.income_categories where name = '${name}')`;
    await expect(change(fund(SOLD))).rejects.toThrow(/cùng sổ/);
    await expect(change(source("Bán cá"))).rejects.toThrow(/cùng sổ/);
    expect(await change(`${fund("Két chính")}, amount = 5`)).toHaveLength(1);
    expect(await change(`${fund(SOLD)}, ${source("Bán cá")}`)).toHaveLength(1);
    expect(await bookOf(room.id)).toBe("fish");
  });

  it("say that a source is missing the way they did before", async () => {
    await expect(
      database.as(
        manager,
        `insert into public.incomes
          (income_date, category_id, amount, payment_method_id, account_id, description)
        select '2026-12-30', $1, 5, m.id, m.default_account_id, 'Không có nguồn'
          from public.payment_methods m where m.code = 'CASH'`,
        [randomUUID()],
      ),
    ).rejects.toThrow(/incomes_category_id_fkey/);
  });

  it("never let a source, a kind, a fund or a department change sides", async () => {
    for (const [table, name] of [
      ["income_categories", "Spa"],
      ["expense_categories", "Tôm, cá giống"],
      ["money_accounts", SOLD],
      ["departments", "Ao tôm"],
    ]) {
      await expect(
        database.as(
          manager,
          `update public.${table}
              set book = (case when book = 'fish' then 'garden' else 'fish' end)::public.finance_book
            where name = $1`,
          [name],
        ),
      ).rejects.toThrow(`Không chuyển "${name}" sang sổ khác được`);
    }
  });

  it("may each have a source of the same name, once", async () => {
    const add = (book: string) =>
      database.as(
        manager,
        "insert into public.income_categories (name, book) values ('Khác', $1::public.finance_book)",
        [book],
      );
    await add("fish");
    await expect(add("fish")).rejects.toThrow(/book_name_key/);
    await expect(add("resort")).rejects.toThrow(/book_name_key/);
  });

  it("add up what was sold each for itself", async () => {
    const items = JSON.stringify([
      { name: "Cá rô phi", quantity: 10, unit: "kg", unit_price: 30_000 },
    ]);
    await addIncome("Bán cá", SOLD, { amount: 300_000, items });
    await addIncome("Nhà hàng", CASH, { amount: 300_000, items });
    const sold = (rest: string) =>
      database.as<{ source: string }>(
        manager,
        `select source from public.sold_item_totals('2026-12-01', '2026-12-31'${rest})`,
      );
    expect(await sold(", 'fish'")).toEqual([{ source: "Bán cá" }]);
    // The app before this change asks without a book.
    expect(await sold("")).toEqual([{ source: "Nhà hàng" }]);
  });

  it("are read by whoever reads finance, and by nobody else", async () => {
    const read = async (role: string) =>
      (
        await database.as(
          await database.createUser(role, role),
          "select id from public.finance_entries where book = 'fish'",
        )
      ).length;
    expect(await read("director")).toBeGreaterThan(0);
    expect(await read("receptionist")).toBeGreaterThan(0);
    expect(await read("housekeeping")).toBe(0);
  });
});

describe("the books that are there already", () => {
  it("stay to the last đồng, and an unused source of fish moves over", async () => {
    const old = await createDatabase({ before: "20261230000000" });
    const user = await old.createUser("quan-ly", "manager");
    await old.db.exec(`
      insert into public.income_categories (name, sort_order)
      values ('Bán cá rô phi', 6), ('Bán cá tra', 6), ('Bán cám', 6);`);
    const options = { db: old, user };
    await addIncome("Tiền phòng", CASH, { ...options, amount: 450_000 });
    await addIncome("Bán cá tra", CASH, { ...options, amount: 90_000 });
    const snapshot = async () =>
      (
        await old.db.query(
          `select to_jsonb(i) as row from public.incomes i order by number`,
        )
      ).rows;
    const [records, funds] = [await snapshot(), await balances(old, user)];

    await old.migrate();

    expect(await snapshot()).toEqual(records);
    expect(await balances(old, user)).toEqual({
      ...funds,
      [SOLD]: 0,
      "Tiền bán nông sản": 0,
      "Tiền bán lúa": 0,
      "Tiền bán gà, vịt": 0,
      [OWED]: 0,
      "Sếp đã trả": 0,
    });
    const { rows } = await old.db.query<{ name: string; book: string }>(
      "select name, book from public.income_categories where name like 'Bán c%' order by name",
    );
    expect(
      Object.fromEntries(rows.map(({ name, book }) => [name, book])),
    ).toEqual({
      "Bán cá rô phi": "fish",
      // Has an income in a fund of the resort.
      "Bán cá tra": "resort",
      "Bán cám": "resort",
    });
    await old.db.close();
  }, 60_000);

  it("give every area what it spent until now, and change nothing else", async () => {
    const old = await createDatabase({ before: "20261231000000" });
    const user = await old.createUser("quan-ly", "manager");
    await old.db.exec(`
      insert into public.expense_categories (name) values ('Trồng trọt & chăn nuôi');
      insert into public.departments (code, name) values ('NG', 'Nuôi gà'), ('NV', 'Nuôi vịt');`);
    const spend = (
      department: string,
      amount: number,
      { kind = "Trồng trọt & chăn nuôi", account = OWED } = {},
    ) =>
      old.as(
        user,
        `insert into public.expenses
          (expense_date, category_id, department_id, account_id, status, amount, description, items)
        select '2026-12-08', c.id, d.id, a.id, 'paid', $2, 'Mua đồ ngày 08/12',
          jsonb_build_array(jsonb_build_object('name', 'Phân bò', 'unit', '', 'quantity', 1, 'unit_price', $2::bigint))
          from public.expense_categories c, public.departments d, public.money_accounts a
          where c.name = $3 and c.book = 'resort' and d.name = $1 and a.name = $4`,
        [department, amount, kind, account],
      );
    await spend("Vườn", 700_000);
    await spend("Vườn", 5_000_000, { kind: "Lương & bảo hiểm" });
    await spend("Ao tôm", 300_000, { account: "Sếp đã trả" });
    await spend("Nuôi gà", 200_000);
    await spend("Nuôi vịt", 100_000);
    await spend("Nhà hàng", 900_000, { kind: "Thực phẩm", account: CASH });
    const snapshot = async () =>
      (
        await old.db.query(
          "select to_jsonb(e) - 'category_id' as row from public.expenses e order by number",
        )
      ).rows;
    const [records, funds] = [await snapshot(), await balances(old, user)];

    await old.migrate();

    expect(await snapshot()).toEqual(records);
    expect(await balances(old, user)).toMatchObject({
      [CASH]: funds[CASH],
      [OWED]: funds[OWED],
      "Sếp đã trả": funds["Sếp đã trả"],
    });
    const { rows } = await old.db.query(
      `select book, department, category, amount::int from public.finance_entries
        order by book, department, amount`,
    );
    expect(rows.map((row) => Object.values(row as object).join(" · "))).toEqual(
      [
        "resort · Nhà hàng · Thực phẩm · 900000",
        "fish · Ao tôm · Chi hằng ngày · 300000",
        "garden · Vườn · Chi hằng ngày · 700000",
        "garden · Vườn · Lương & bảo hiểm · 5000000",
        "poultry · Nuôi gà · Chi hằng ngày · 200000",
        "poultry · Nuôi vịt · Chi hằng ngày · 100000",
      ],
    );
    const { rows: names } = await old.db.query<{ name: string }>(
      "select name from public.departments where book <> 'resort' order by name",
    );
    expect(names.map(({ name }) => name)).toEqual([
      "Ao tôm",
      "Nuôi gà",
      "Nuôi vịt",
      "Ruộng",
      "Vườn",
    ]);
    await old.db.close();
  }, 60_000);

  it.each([
    ["moves to the fields while nothing was sold", false, ["field"]],
    ["stays with what the garden sold of it", true, ["field", "garden"]],
  ])(
    "rice %s",
    async (_, sold, books) => {
      const old = await createDatabase({ before: "20261231030000" });
      const user = await old.createUser("quan-ly", "manager");
      if (sold) {
        await addIncome("Bán lúa", "Tiền bán nông sản", { db: old, user });
      }
      const written = async () =>
        (
          await old.db.query(
            "select id, kind, amount, book::text, category from public.finance_entries order by id",
          )
        ).rows;
      const before = await written();

      await old.migrate();

      expect(await written()).toEqual(before);
      const { rows } = await old.db.query<{ book: string }>(
        "select book::text from public.income_categories where name = 'Bán lúa' order by 1",
      );
      expect(rows.map(({ book }) => book)).toEqual(books);
      await old.db.close();
    },
    60_000,
  );

  it("stay as they are when a fund of the resort paid for the garden", async () => {
    const old = await createDatabase({ before: "20261231000000" });
    const user = await old.createUser("quan-ly", "manager");
    await old.as(
      user,
      `insert into public.expenses
        (expense_date, category_id, department_id, account_id, status, amount, description)
      select '2026-12-08', c.id, d.id, a.id, 'paid', 5000, 'Phân bò'
        from public.expense_categories c, public.departments d, public.money_accounts a
        where c.name = 'Khác' and c.book = 'resort' and d.name = 'Vườn' and a.name = $1`,
      [CASH],
    );
    await expect(old.migrate()).rejects.toThrow(/đổi quỹ các khoản đó trước/);
    await old.db.close();
  }, 60_000);
});
