// @vitest-environment node
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createDatabase } from "./database";

/** The stock ledger of the inventory migration (FR-I01 to FR-I10, ADR 0014). */

let database: Awaited<ReturnType<typeof createDatabase>>;
let manager: string;
let receptionist: string;
let housekeeping: string;
let guest: string;
let main: string;
let kitchen: string;
let department: string;
let today: string;

type Posted = { id: string; number: string; expense_number: string | null };
type Fields = Record<string, unknown>;

beforeAll(async () => {
  database = await createDatabase();
  const { createUser, db } = database;
  manager = await createUser("quan-ly", "manager");
  receptionist = await createUser("le-tan", "receptionist");
  housekeeping = await createUser("buong", "housekeeping");
  guest = await createUser("khach", "guest");
  const idOf = async (table: string, name: string) =>
    (
      await db.query<{ id: string }>(
        `select id from public.${table} where name = $1`,
        [name],
      )
    ).rows[0].id;
  main = await idOf("warehouses", "Kho tổng");
  kitchen = await idOf("warehouses", "Kho bếp");
  department = await idOf("departments", "Nhà hàng");
  today = (
    await db.query<{ d: string }>(
      "select (now() at time zone 'Asia/Ho_Chi_Minh')::date::text as d",
    )
  ).rows[0].d;
}, 60_000);

afterAll(() => database.db.close());

const day = (offset: number) =>
  new Date(Date.parse(`${today}T00:00:00Z`) + offset * 86_400_000)
    .toISOString()
    .slice(0, 10);

let item: string;
let count = 0;

async function newItem(fields: Fields = {}) {
  count += 1;
  const row = {
    name: `Mặt hàng ${count}`,
    base_unit: "lon",
    units: JSON.stringify([{ name: "thùng", factor: 24 }]),
    track_expiry: false,
    ...fields,
  };
  const [saved] = await database.as<{ id: string; sku: string }>(
    manager,
    `insert into public.items (name, base_unit, units, track_expiry, category_id)
     values ($1, $2, $3, $4,
       (select id from public.item_categories where name = 'Đồ uống'))
     returning id, sku`,
    [row.name, row.base_unit, row.units, row.track_expiry],
  );
  return saved;
}

beforeEach(async () => {
  item = (await newItem()).id;
});

async function post(fields: Fields, user = manager): Promise<Posted> {
  const [row] = await database.as<{ r: Posted }>(
    user,
    "select public.post_stock_document($1) as r",
    [JSON.stringify({ warehouse_id: main, doc_date: today, ...fields })],
  );
  return row.r;
}

const line = (quantity: number, more: Fields = {}) => ({
  item_id: item,
  unit: "lon",
  quantity,
  ...more,
});
const receive = (quantity: number, amount: number, more: Fields = {}) => {
  const { line: extra, ...doc } = more as { line?: Fields };
  return post({
    type: "receipt",
    reason: "purchase",
    lines: [line(quantity, { amount, ...extra })],
    ...doc,
  });
};
const issue = (quantity: number, more: Fields = {}) => {
  const { line: extra, ...doc } = more as { line?: Fields };
  return post({
    type: "issue",
    reason: "use",
    department_id: department,
    lines: [line(quantity, extra)],
    ...doc,
  });
};
const cancel = (id: string, deleteExpense = false, user = manager) =>
  database.as(user, "select public.void_stock_document($1, $2, $3)", [
    id,
    "Nhập nhầm",
    deleteExpense,
  ]);

/** Quantity and value of the test item in one warehouse. */
async function stock(warehouse = main) {
  const [row] = await database.as<{ quantity: string; value: number }>(
    manager,
    "select quantity, value from public.stock_balances where item_id = $1 and warehouse_id = $2",
    [item, warehouse],
  );
  return row ? [Number(row.quantity), Number(row.value)] : [0, 0];
}

async function lots(warehouse = main) {
  const rows = await database.as<{ expiry: string; quantity: string }>(
    manager,
    `select expiry_date::text as expiry, quantity from public.stock_lots
      where item_id = $1 and warehouse_id = $2 order by expiry_date`,
    [item, warehouse],
  );
  return rows.map((row) => [row.expiry, Number(row.quantity)]);
}

async function report(from: string, to: string, warehouse: string | null) {
  const [row] = await database.as<Record<string, string>>(
    manager,
    "select * from public.stock_report($1, $2, $3) where item_id = $4",
    [from, to, warehouse, item],
  );
  if (!row) return null;
  const { item_id: _, ...figures } = row;
  void _;
  return Object.fromEntries(
    Object.entries(figures).map(([key, value]) => [key, Number(value)]),
  );
}

describe("items", () => {
  it("gives a code to an item without one, and skips a code already used", async () => {
    const { sku } = await newItem();
    expect(sku).toMatch(/^VT-\d{4}$/);
    const next = `VT-${String(Number(sku.slice(3)) + 1).padStart(4, "0")}`;
    await database.db.query("update public.items set sku = $1 where id = $2", [
      next.toLowerCase(),
      item,
    ]);
    expect((await newItem()).sku).not.toBe(next);
  });

  it("refuses the same name twice, whatever the capitals", async () => {
    await newItem({ name: "Bia Saigon" });
    await expect(newItem({ name: "BIA SAIGON" })).rejects.toThrow(/items_name/);
  });

  it.each([
    [[{ name: "lon", factor: 2 }], "the base unit"],
    [[{ name: "thùng", factor: 0 }], "a factor of 0"],
    [[{ name: "", factor: 2 }], "no name"],
    [
      [
        { name: "Lốc", factor: 6 },
        { name: "lốc", factor: 4 },
      ],
      "a unit twice",
    ],
  ])("refuses units with %j", async (units) => {
    await expect(newItem({ units: JSON.stringify(units) })).rejects.toThrow(
      /items_units_valid/,
    );
  });

  it("keeps the base unit once goods have moved", async () => {
    const change = () =>
      database.as(
        manager,
        "update public.items set base_unit = 'chai' where id = $1",
        [item],
      );
    await change();
    await database.as(
      manager,
      "update public.items set base_unit = 'lon' where id = $1",
      [item],
    );
    await receive(1, 100);
    await expect(change()).rejects.toThrow(/đơn vị gốc/);
  });
});

describe("receiving and issuing", () => {
  it("converts the purchase unit and numbers the document by type and month", async () => {
    const doc = await receive(2, 480_000, { line: { unit: "thùng" } });
    expect(doc.number).toMatch(/^NK-\d{4}-\d{4}$/);
    expect(await stock()).toEqual([48, 480_000]);
  });

  it("ignores a factor sent by the form", async () => {
    await receive(1, 1000, { line: { unit: "thùng", factor: 1000 } });
    expect((await stock())[0]).toBe(24);
  });

  it("issues at the weighted average cost", async () => {
    await receive(10, 1000);
    await receive(10, 2000);
    await issue(5);
    expect(await stock()).toEqual([15, 2250]);
  });

  it("leaves no value behind when the last unit goes, despite rounding", async () => {
    await receive(3, 100);
    await issue(1);
    await issue(1);
    expect(await stock()).toEqual([1, 33]);
    await issue(1);
    expect(await stock()).toEqual([0, 0]);
  });

  it("never lets stock go below zero, and then records nothing", async () => {
    await receive(5, 500);
    await expect(issue(6)).rejects.toThrow(/chỉ còn 5 lon/);
    // Two lines of one document count together.
    await expect(issue(0, { lines: [line(3), line(3)] })).rejects.toThrow(
      /chỉ còn 2 lon/,
    );
    expect(await stock()).toEqual([5, 500]);
  });

  it("refuses an issue dated before the goods came", async () => {
    await receive(5, 500);
    await expect(issue(1, { doc_date: day(-1) })).rejects.toThrow(
      /Không đủ hàng: ngày/,
    );
    await receive(5, 500, { doc_date: day(-3) });
    await issue(1, { doc_date: day(-1) });
    expect((await stock())[0]).toBe(9);
  });

  it("refuses a date in the future, no lines and a quantity of 0", async () => {
    await expect(receive(1, 1, { doc_date: day(1) })).rejects.toThrow(
      /sau hôm nay/,
    );
    await expect(receive(1, 1, { lines: [] })).rejects.toThrow(/ít nhất một/);
    await expect(receive(0, 1)).rejects.toThrow(/lớn hơn 0/);
    await expect(receive(-1, 1)).rejects.toThrow(/lớn hơn 0/);
    await expect(receive(1, -1)).rejects.toThrow(/không được âm/);
  });

  it("needs a reason, a department for use and a note for other", async () => {
    await receive(5, 500);
    await expect(issue(1, { reason: null })).rejects.toThrow(/reason/);
    await expect(issue(1, { reason: "purchase" })).rejects.toThrow(/reason/);
    await expect(issue(1, { department_id: null })).rejects.toThrow(
      /needs_department/,
    );
    await expect(issue(1, { reason: "other" })).rejects.toThrow(/needs_note/);
    await issue(1, { reason: "damaged", department_id: null });
  });

  it("refuses to receive an item or use a warehouse that is out of use", async () => {
    await database.db.query(
      "update public.items set is_active = false where id = $1",
      [item],
    );
    await expect(receive(1, 1)).rejects.toThrow(/ngừng dùng/);
    const { rows } = await database.db.query<{ id: string }>(
      "insert into public.warehouses (name, is_active) values ('Kho cũ', false) returning id",
    );
    await expect(receive(1, 1, { warehouse_id: rows[0].id })).rejects.toThrow(
      /không còn dùng/,
    );
  });
});

describe("saving twice", () => {
  it("records a document sent again once, and says so when it changed", async () => {
    const id = randomUUID();
    const first = await receive(5, 500, { id });
    expect(await receive(5, 500, { id })).toEqual(first);
    expect(await stock()).toEqual([5, 500]);
    await expect(receive(6, 500, { id })).rejects.toThrow(/lần bấm trước/);
  });
});

describe("lots and expiry dates", () => {
  beforeEach(async () => {
    item = (await newItem({ track_expiry: true })).id;
  });

  it("asks for the expiry date of a tracked item", async () => {
    await expect(receive(1, 1)).rejects.toThrow(/hạn sử dụng/);
  });

  it("takes what expires first, over several lots", async () => {
    await receive(5, 500, { line: { expiry_date: day(60) } });
    await receive(5, 500, { line: { expiry_date: day(10) } });
    await issue(7);
    expect(await lots()).toEqual([[day(60), 3]]);
    expect(await stock()).toEqual([3, 300]);
  });

  it("takes only from a chosen lot", async () => {
    await receive(5, 500, { line: { expiry_date: day(60) } });
    await receive(5, 500, { line: { expiry_date: day(10) } });
    await issue(2, { line: { expiry_date: day(60) } });
    expect(await lots()).toEqual([
      [day(10), 5],
      [day(60), 3],
    ]);
    await expect(issue(4, { line: { expiry_date: day(60) } })).rejects.toThrow(
      /Lô đã chọn .* chỉ còn 3 lon/,
    );
  });

  it("keeps lots when goods change warehouse", async () => {
    await receive(5, 500, { line: { expiry_date: day(10), lot_no: "A1" } });
    await post({
      type: "transfer",
      to_warehouse_id: kitchen,
      lines: [line(2)],
    });
    expect(await lots(kitchen)).toEqual([[day(10), 2]]);
  });
});

describe("transfers", () => {
  it("moves quantity and value, and creates none", async () => {
    await receive(3, 100);
    const doc = await post({
      type: "transfer",
      to_warehouse_id: kitchen,
      lines: [line(2)],
    });
    expect(doc.number).toMatch(/^DC-/);
    expect(await stock()).toEqual([1, 33]);
    expect(await stock(kitchen)).toEqual([2, 67]);
  });

  it("needs another warehouse", async () => {
    await receive(3, 100);
    const lines = [line(1)];
    await expect(post({ type: "transfer", lines })).rejects.toThrow(/transfer/);
    await expect(
      post({ type: "transfer", to_warehouse_id: main, lines }),
    ).rejects.toThrow(/transfer/);
  });

  it("can be cancelled while the goods are still there", async () => {
    await receive(3, 100);
    const doc = await post({
      type: "transfer",
      to_warehouse_id: kitchen,
      lines: [line(2)],
    });
    await cancel(doc.id);
    expect(await stock()).toEqual([3, 100]);
    expect(await stock(kitchen)).toEqual([0, 0]);
  });
});

describe("counts", () => {
  const countAs = (counted: number, booked: number, more: Fields = {}) =>
    post({ type: "count", lines: [line(counted, { booked, ...more })] });

  it("books a shortage and a surplus at the average cost", async () => {
    await receive(10, 1000);
    const doc = await countAs(8, 10);
    expect(doc.number).toMatch(/^KK-/);
    expect(await stock()).toEqual([8, 800]);
    await countAs(9, 8);
    expect(await stock()).toEqual([9, 900]);
  });

  it("records a line without a difference but moves nothing", async () => {
    await receive(10, 1000);
    const doc = await countAs(10, 10);
    const { rows } = await database.db.query<{ n: number }>(
      "select count(*)::int as n from public.stock_movements where document_id = $1",
      [doc.id],
    );
    expect(rows[0].n).toBe(0);
  });

  it("can find a shelf empty, and values a find by the last purchase", async () => {
    await receive(10, 1000);
    await countAs(0, 10);
    expect(await stock()).toEqual([0, 0]);
    await countAs(2, 0);
    expect(await stock()).toEqual([2, 200]);
  });

  it("refuses when stock moved after the sheet was opened", async () => {
    await receive(10, 1000);
    await issue(1);
    await expect(countAs(10, 10)).rejects.toThrow(/vừa đổi thành 9 lon/);
  });

  it("counts one lot without touching the others", async () => {
    await receive(5, 500, { line: { expiry_date: day(10) } });
    await receive(5, 500, { line: { expiry_date: day(60) } });
    await countAs(3, 5, { expiry_date: day(60) });
    expect(await lots()).toEqual([
      [day(10), 5],
      [day(60), 3],
    ]);
  });

  it("is always dated today", async () => {
    await receive(1, 100, { doc_date: day(-5) });
    const doc = await post({
      type: "count",
      doc_date: day(-4),
      lines: [line(1, { booked: 1 })],
    });
    const { rows } = await database.db.query<{ d: string }>(
      "select doc_date::text as d from public.stock_documents where id = $1",
      [doc.id],
    );
    expect(rows[0].d).toBe(today);
  });
});

describe("cancelling", () => {
  it("puts issued goods back at the same value, once", async () => {
    await receive(3, 100);
    const doc = await issue(2);
    await cancel(doc.id);
    await cancel(doc.id);
    expect(await stock()).toEqual([3, 100]);
  });

  it("refuses to cancel a receipt whose goods are gone", async () => {
    const doc = await receive(5, 500);
    await issue(1);
    await expect(cancel(doc.id)).rejects.toThrow(/Không đủ hàng/);
    expect(await stock()).toEqual([4, 400]);
  });

  it("never leaves value without goods, or goods worth less than nothing", async () => {
    await receive(10, 1000);
    const dear = await receive(10, 10_000);
    await issue(5);
    await cancel(dear.id);
    const [quantity, value] = await stock();
    expect(quantity).toBe(5);
    expect(value).toBeGreaterThan(0);

    item = (await newItem()).id;
    await receive(10, 1000);
    const second = await receive(10, 2000);
    await issue(10);
    await cancel(second.id);
    expect(await stock()).toEqual([0, 0]);
  });

  it("needs a reason and a document that exists", async () => {
    const doc = await receive(1, 100);
    const run = (id: string, reason: string) =>
      database.as(manager, "select public.void_stock_document($1, $2)", [
        id,
        reason,
      ]);
    await expect(run(doc.id, " ")).rejects.toThrow(/lý do/);
    await expect(run(randomUUID(), "x")).rejects.toThrow(/Không tìm thấy/);
  });
});

describe("editing", () => {
  const edit = (old: Posted, fields: Fields, user = manager) =>
    post({ replaces: old.id, ...fields }, user);
  const editReceipt = (
    old: Posted,
    quantity: number,
    amount: number,
    more: Fields = {},
  ) => receive(quantity, amount, { replaces: old.id, ...more });

  it("replaces the old version, which says by what", async () => {
    const old = await receive(10, 1000);
    const doc = await editReceipt(old, 12, 1800);
    expect(await stock()).toEqual([12, 1800]);
    const { rows } = await database.db.query<Record<string, unknown>>(
      "select void_reason, voided_by from public.stock_documents where id = $1",
      [old.id],
    );
    expect(rows[0]).toEqual({
      void_reason: `Đã sửa, thay bằng phiếu ${doc.number}`,
      voided_by: manager,
    });
    expect(await report(today, today, null)).toMatchObject({
      in_quantity: 12,
      in_value: 1800,
      closing_value: 1800,
    });
  });

  it("can raise a receipt whose goods have partly left", async () => {
    const old = await receive(10, 1000);
    await issue(8);
    await editReceipt(old, 12, 1200);
    expect(await stock()).toEqual([4, 400]);
  });

  it("changes nothing when nothing was changed, also among other prices", async () => {
    await receive(10, 1000);
    const old = await receive(10, 10_000);
    await issue(10);
    const before = await stock();
    await editReceipt(old, 10, 10_000);
    expect(await stock()).toEqual(before);
  });

  it("gives a corrected price only to the goods that are still there", async () => {
    const old = await receive(10, 1000);
    await issue(8);
    const cheaper = await editReceipt(old, 10, 500);
    expect(await stock()).toEqual([2, 100]);
    await issue(2);
    await editReceipt(cheaper, 10, 9000);
    expect(await stock()).toEqual([0, 0]);
    const figures = await report(today, today, null);
    expect(figures!.in_value - figures!.out_value).toBe(0);
  });

  it("never leaves goods worth less than nothing", async () => {
    await receive(10, 1000);
    const dear = await receive(10, 10_000);
    await issue(10);
    await editReceipt(dear, 10, 1000);
    expect(await stock()).toEqual([10, 1000]);
  });

  it("refuses to go below what has left, and then changes nothing", async () => {
    const old = await receive(10, 1000);
    await issue(8);
    await expect(editReceipt(old, 7, 700)).rejects.toThrow(/Không đủ hàng/);
    await expect(
      editReceipt(old, 10, 1000, { warehouse_id: kitchen }),
    ).rejects.toThrow(/Không đủ hàng/);
    await editReceipt(old, 8, 800);
    expect(await stock()).toEqual([0, 0]);
  });

  it("takes an item out of a receipt and puts another in", async () => {
    const old = await receive(10, 1000);
    const first = item;
    item = (await newItem()).id;
    await editReceipt(old, 3, 300);
    expect(await stock()).toEqual([3, 300]);
    item = first;
    expect(await stock()).toEqual([0, 0]);
  });

  it("can issue more than what is left without the old version", async () => {
    await receive(10, 1000);
    const old = await issue(8);
    const lines = [line(10)];
    const use = { type: "issue", reason: "use", department_id: department };
    await edit(old, { ...use, lines });
    expect(await stock()).toEqual([0, 0]);
    await expect(edit(old, { ...use, lines })).rejects.toThrow(/nơi khác/);
  });

  it("edits a transfer while the goods are still there", async () => {
    await receive(10, 1000);
    const transfer = { type: "transfer", to_warehouse_id: kitchen };
    const old = await post({ ...transfer, lines: [line(4)] });
    const next = await edit(old, { ...transfer, lines: [line(6)] });
    expect([await stock(), await stock(kitchen)]).toEqual([
      [4, 400],
      [6, 600],
    ]);
    await issue(5, { warehouse_id: kitchen });
    await expect(edit(next, { ...transfer, lines: [line(6)] })).rejects.toThrow(
      /Không đủ hàng/,
    );
  });

  it("records an edit sent twice once", async () => {
    const old = await receive(10, 1000);
    const id = randomUUID();
    const first = await editReceipt(old, 5, 500, { id });
    expect(await editReceipt(old, 5, 500, { id })).toEqual(first);
    expect(await stock()).toEqual([5, 500]);
  });

  it("is not for counts, nor for another kind of document", async () => {
    const old = await receive(10, 1000);
    await expect(
      edit(old, {
        type: "transfer",
        to_warehouse_id: kitchen,
        lines: [line(1)],
      }),
    ).rejects.toThrow(/Không sửa được/);
    const count = await post({
      type: "count",
      lines: [line(9, { booked: 10 })],
    });
    await expect(
      edit(count, { type: "count", lines: [line(8, { booked: 9 })] }),
    ).rejects.toThrow(/Không sửa được/);
  });

  it("still takes an item and a warehouse that went out of use", async () => {
    const old = await receive(10, 1000);
    await database.as(
      manager,
      "update public.items set is_active = false where id = $1",
      [item],
    );
    await editReceipt(old, 11, 1100);
    expect(await stock()).toEqual([11, 1100]);
  });

  it("is only for managers", async () => {
    const old = await receive(10, 1000);
    await expect(
      edit(
        old,
        {
          type: "receipt",
          reason: "purchase",
          lines: [line(1, { amount: 1 })],
        },
        receptionist,
      ),
    ).rejects.toThrow(/Chỉ quản lý/);
  });
});

describe("the expense of a purchase", () => {
  let expense: Fields;
  let supplier: string;

  beforeEach(async () => {
    const { rows } = await database.db.query<Record<string, string>>(
      `select (select id from public.expense_categories where name = 'Đồ uống') as category_id,
              (select id from public.money_accounts order by sort_order limit 1) as account_id`,
    );
    expense = { ...rows[0], department_id: department, status: "draft" };
    [{ id: supplier }] = await database.as<{ id: string }>(
      manager,
      "insert into public.suppliers (name) values ($1) returning id",
      [`Đại lý ${randomUUID()}`],
    );
  });

  const totals = async () => {
    const [row] = await database.as<{ purchased: number; owed: number }>(
      manager,
      "select purchased, owed from public.supplier_totals where supplier_id = $1",
      [supplier],
    );
    return [Number(row.purchased), Number(row.owed)];
  };

  it("is written with the items bought, and counts as owed until paid", async () => {
    // 190.000 / 6 is not a round price; the total still has to agree.
    const doc = await receive(6, 190_000, { supplier_id: supplier, expense });
    expect(doc.expense_number).toMatch(/^PC-/);
    const { rows } = await database.db.query<Record<string, unknown>>(
      "select amount, items, supplier_name, created_by from public.expenses where stock_document_id = $1",
      [doc.id],
    );
    expect(rows[0]).toMatchObject({
      amount: 190_000,
      items: [{ quantity: 6, unit: "lon", unit_price: 31_666.666667 }],
      created_by: manager,
    });
    expect(await totals()).toEqual([190_000, 190_000]);
    await database.as(
      manager,
      "update public.expenses set status = 'paid', account_id = $2 where stock_document_id = $1",
      [doc.id, expense.account_id],
    );
    expect(await totals()).toEqual([190_000, 0]);
  });

  it("is refused without a fund when paid, and nothing is received then", async () => {
    await expect(
      receive(1, 100, {
        expense: { ...expense, status: "paid", account_id: null },
      }),
    ).rejects.toThrow(/paid_needs_account/);
    expect(await stock()).toEqual([0, 0]);
  });

  it("is only for purchases that cost something", async () => {
    await expect(
      receive(1, 100, { reason: "opening", expense }),
    ).rejects.toThrow(/mua hàng/);
    await expect(receive(1, 0, { expense })).rejects.toThrow(/mua hàng/);
  });

  it("stays the same expense when the receipt is edited", async () => {
    const old = await receive(1, 100, { supplier_id: supplier, expense });
    const paid = { ...expense, status: "paid" };
    const doc = await receive(2, 300, {
      replaces: old.id,
      supplier_id: supplier,
      expense: paid,
    });
    expect(doc.expense_number).toBe(old.expense_number);
    const read = async () =>
      (
        await database.db.query<Record<string, unknown>>(
          `select amount, status, stock_document_id, description
             from public.expenses where number = $1`,
          [old.expense_number],
        )
      ).rows;
    expect(await read()).toEqual([
      {
        amount: 300,
        status: "paid",
        stock_document_id: doc.id,
        description: `Nhập kho ${doc.number}`,
      },
    ]);
    expect(await totals()).toEqual([300, 0]);

    // Edited to "Không ghi": the expense goes.
    const last = await receive(2, 300, { replaces: doc.id });
    expect(last.expense_number).toBeNull();
    expect(await read()).toEqual([]);
  });

  it("is deleted with a cancelled receipt only when asked", async () => {
    const left = async (id: string) =>
      (
        await database.db.query(
          "select 1 from public.expenses where stock_document_id = $1",
          [id],
        )
      ).rows.length;
    const kept = await receive(1, 100, { expense });
    await cancel(kept.id);
    expect(await left(kept.id)).toBe(1);
    const gone = await receive(1, 100, { expense });
    await cancel(gone.id, true);
    expect(await left(gone.id)).toBe(0);
  });
});

describe("the report", () => {
  it("adds up: opening + in − out = closing", async () => {
    await receive(10, 1000, { doc_date: day(-10) });
    await issue(2, { doc_date: day(-9) });
    await receive(5, 700, { doc_date: day(-3) });
    await issue(3, { doc_date: day(-2) });
    const wrong = await issue(1, { doc_date: day(-2) });
    await cancel(wrong.id);
    const row = (await report(day(-5), day(0), main))!;
    expect(row).toMatchObject({
      opening_quantity: 8,
      opening_value: 800,
      in_quantity: 5,
      in_value: 700,
      out_quantity: 3,
      closing_quantity: 10,
    });
    expect(row.opening_value + row.in_value - row.out_value).toBe(
      row.closing_value,
    );
    expect(row.closing_value).toBe((await stock())[1]);
  });

  it("counts a transfer per warehouse but not for the whole resort", async () => {
    await receive(10, 1000);
    await post({
      type: "transfer",
      to_warehouse_id: kitchen,
      lines: [line(4)],
    });
    expect(await report(today, today, null)).toMatchObject({
      in_quantity: 10,
      out_quantity: 0,
      closing_quantity: 10,
    });
    expect(await report(today, today, main)).toMatchObject({
      out_quantity: 4,
      closing_quantity: 6,
    });
    expect(await report(today, today, kitchen)).toMatchObject({
      in_quantity: 4,
      closing_quantity: 4,
    });
  });

  it("tells where the goods went, without cancelled issues", async () => {
    await receive(10, 1000, { doc_date: day(-400) });
    await issue(3, { doc_date: day(-400) });
    await issue(1, {
      doc_date: day(-400),
      reason: "damaged",
      department_id: null,
    });
    await cancel((await issue(2, { doc_date: day(-400) })).id);
    const rows = await database.as(
      manager,
      "select reason, department, value::int from public.stock_usage($1, $1) order by value desc",
      [day(-400)],
    );
    expect(rows).toEqual([
      { reason: "use", department: "Nhà hàng", value: 300 },
      { reason: "damaged", department: null, value: 100 },
    ]);
  });
});

describe("access", () => {
  const visible = async (user: string | null, table: string) =>
    (await database.as(user, `select 1 from public.${table} limit 1`)).length;

  it("lets staff read stock, and only finance staff read suppliers", async () => {
    await receive(1, 100);
    await database.as(
      manager,
      "insert into public.suppliers (name) values ($1)",
      [`NCC ${randomUUID()}`],
    );
    for (const table of ["items", "stock_balances", "stock_documents"]) {
      expect(await visible(housekeeping, table), table).toBe(1);
      expect(await visible(guest, table), table).toBe(0);
      await expect(visible(null, table), table).rejects.toThrow(/permission/);
    }
    expect(await visible(receptionist, "suppliers")).toBe(1);
    expect(await visible(housekeeping, "suppliers")).toBe(0);
  });

  it("lets only managers write", async () => {
    const doc = await receive(5, 500);
    for (const user of [receptionist, housekeeping, guest]) {
      await expect(
        post({ type: "receipt", reason: "purchase", lines: [line(1)] }, user),
      ).rejects.toThrow(/Chỉ quản lý/);
      await expect(cancel(doc.id, false, user)).rejects.toThrow(/Chỉ quản lý/);
      await expect(
        database.as(user, "insert into public.warehouses (name) values ('X')"),
      ).rejects.toThrow(/row-level security/);
    }
  });

  it("lets nobody write the ledger directly, not even a manager", async () => {
    await receive(5, 500);
    for (const sql of [
      "update public.stock_movements set quantity = 99",
      "delete from public.stock_movements",
      "update public.stock_documents set total_value = 0",
      "delete from public.stock_documents",
      "select public.assert_stock('{}')",
    ]) {
      await expect(database.as(manager, sql), sql).rejects.toThrow(
        /permission denied/,
      );
    }
  });

  it("lets managers delete only what no document uses", async () => {
    const remove = (user: string, table: string, id: string) =>
      database.as(
        user,
        `delete from public.${table} where id = $1 returning id`,
        [id],
      );
    const unused = (await newItem()).id;
    expect(await remove(receptionist, "items", unused)).toEqual([]);
    expect(await remove(manager, "items", unused)).toHaveLength(1);
    await receive(1, 100);
    await expect(remove(manager, "items", item)).rejects.toThrow(/foreign key/);
    await expect(remove(manager, "warehouses", main)).rejects.toThrow(
      /foreign key/,
    );
  });

  it("writes who posted and who cancelled to the audit log", async () => {
    const doc = await receive(1, 100);
    await cancel(doc.id);
    const rows = await database.as(
      manager,
      "select action, actor from public.audit_log where row_id = $1 order by id",
      [doc.id],
    );
    expect(rows[0]).toEqual({ action: "insert", actor: manager });
    expect(rows.at(-1)).toEqual({ action: "void", actor: manager });
  });
});
