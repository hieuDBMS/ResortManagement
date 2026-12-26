// @vitest-environment node
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createDatabase } from "./database";

/** Which photo belongs to which record (FR-F26, ADR 0026). */

let database: Awaited<ReturnType<typeof createDatabase>>;
let manager: string;
let receptionist: string;
let housekeeping: string;
let main: string;
let item: string;

const one = async <T>(sql: string, params: unknown[] = [], user = manager) =>
  (await database.as<T>(user, sql, params))[0];

beforeAll(async () => {
  database = await createDatabase();
  manager = await database.createUser("quan-ly", "manager");
  receptionist = await database.createUser("le-tan", "receptionist");
  housekeeping = await database.createUser("buong", "housekeeping");
  main = (
    await one<{ id: string }>(
      "select id from public.warehouses where name = 'Kho tổng'",
    )
  ).id;
  item = (
    await one<{ id: string }>(
      `insert into public.items (name, base_unit, category_id)
      values ('Bia', 'lon', (select id from public.item_categories where name = 'Đồ uống'))
      returning id`,
    )
  ).id;
}, 60_000);
afterAll(() => database.db.close());

const newFile = async (user = manager, more = {}) => {
  const file = {
    id: randomUUID(),
    drive_id: randomUUID(),
    mime_type: "image/jpeg",
    ...more,
  };
  await database.as(
    user,
    `insert into public.receipt_files (id, drive_id, name, mime_type, size)
    values ($1, $2, 'Bill', $3, 1000)`,
    [file.id, file.drive_id, file.mime_type],
  );
  return file.id;
};

const newIncome = async () =>
  (
    await one<{ id: string }>(
      `insert into public.incomes
        (income_date, category_id, amount, payment_method_id, account_id, description)
      select '2026-12-20', c.id, 100000, m.id, m.default_account_id, 'Bàn 3'
        from public.income_categories c, public.payment_methods m
        where c.name = 'Nhà hàng' and m.code = 'CASH'
      returning id`,
    )
  ).id;

const link = (
  file: string,
  column: "income_id" | "expense_id" | "document_id",
  record: string,
) =>
  database.as(
    manager,
    `insert into public.receipt_links (file_id, ${column}) values ($1, $2)`,
    [file, record],
  );

const receive = async (quantity: number, replaces?: string) =>
  (
    await one<{ r: { id: string } }>(
      "select public.post_stock_document($1) as r",
      [
        JSON.stringify({
          type: "receipt",
          reason: "purchase",
          doc_date: "2026-12-20",
          warehouse_id: main,
          replaces,
          lines: [{ item_id: item, quantity, amount: 1000 }],
        }),
      ],
    )
  ).r.id;

describe("receipt photos", () => {
  it("goes with one record at a time, once", async () => {
    const file = await newFile();
    const income = await newIncome();
    await link(file, "income_id", income);
    await expect(link(file, "income_id", income)).rejects.toThrow(/duplicate/);
    // One photo of two receipts.
    await link(file, "income_id", await newIncome());
    await expect(
      database.as(
        manager,
        "insert into public.receipt_links (file_id) values ($1)",
        [file],
      ),
    ).rejects.toThrow(/receipt_links_one_record/);
  });

  it("loses only the link when a record is deleted: the file still has to leave the Drive", async () => {
    const file = await newFile();
    const income = await newIncome();
    await link(file, "income_id", income);
    await database.as(manager, "delete from public.incomes where id = $1", [
      income,
    ]);
    const rows = (table: string, column: string) =>
      database.as(
        manager,
        `select 1 from public.${table} where ${column} = $1`,
        [file],
      );
    expect(await rows("receipt_links", "file_id")).toHaveLength(0);
    expect(await rows("receipt_files", "id")).toHaveLength(1);
  });

  it("follows a goods receipt to its new version", async () => {
    const file = await newFile();
    const first = await receive(5);
    await link(file, "document_id", first);
    const second = await receive(6, first);
    expect(
      await one(
        "select document_id from public.receipt_links where file_id = $1",
        [file],
      ),
    ).toEqual({ document_id: second });
  });

  it("reaches the version that counts when it arrives after the edit", async () => {
    const first = await receive(5);
    const third = await receive(7, await receive(6, first));
    const file = await newFile();
    await link(file, "document_id", first);
    expect(
      await one(
        "select document_id from public.receipt_links where file_id = $1",
        [file],
      ),
    ).toEqual({ document_id: third });
  });

  it("is written by managers and read by whoever reads finance", async () => {
    await expect(newFile(receptionist)).rejects.toThrow(/row-level security/);
    const file = await newFile();
    const read = (user: string) =>
      database.as(user, "select 1 from public.receipt_files where id = $1", [
        file,
      ]);
    expect(await read(receptionist)).toHaveLength(1);
    expect(await read(housekeeping)).toHaveLength(0);
  });

  it("takes only pictures and PDF files", async () => {
    await expect(newFile(manager, { mime_type: "text/html" })).rejects.toThrow(
      /mime_type/,
    );
  });
});
