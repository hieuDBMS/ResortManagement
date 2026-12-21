// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createDatabase } from "./database";

/** Who may write and decide on purchase requests (FR-P01, FR-P03, ADR 0015). */

let database: Awaited<ReturnType<typeof createDatabase>>;
let manager: string;
let staff: string;
let other: string;
let guest: string;

const ITEM = {
  name: "Khăn tắm",
  quantity: 2.5,
  unit: "cái",
  unit_price: 85_001,
  url: "https://shop.vn/khan",
  image_url: null,
  note: "",
};
type Row = {
  id: string;
  number: string;
  status: string;
  version: number;
  total_amount: number;
  created_by: string;
  created_by_name: string;
  decided_by_name: string | null;
  decision_note: string | null;
};

beforeAll(async () => {
  database = await createDatabase();
  manager = await database.createUser("quan-ly", "manager");
  staff = await database.createUser("buong", "housekeeping");
  other = await database.createUser("le-tan", "receptionist");
  guest = await database.createUser("khach", "guest");
}, 60_000);
afterAll(() => database.db.close());

const add = async (user: string, items: unknown = [ITEM]) =>
  (
    await database.as<Row>(
      user,
      "insert into public.purchase_requests (title, items) values ('Mua khăn', $1) returning *",
      [JSON.stringify(items)],
    )
  )[0];
const update = (user: string, id: string, set: string) =>
  database.as<Row>(
    user,
    `update public.purchase_requests set ${set} where id = $1 returning *`,
    [id],
  );
const remove = (user: string, id: string) =>
  database.as(
    user,
    "delete from public.purchase_requests where id = $1 returning id",
    [id],
  );

describe("writing a request", () => {
  it("numbers it, adds it up and says who asks", async () => {
    const row = await add(staff, [ITEM, { ...ITEM, unit_price: null }]);
    expect(row).toMatchObject({
      status: "pending",
      version: 1,
      total_amount: 212_503, // 2,5 × 85.001, rounded; the other has no price
      created_by: staff,
      created_by_name: "buong@example.com",
    });
    expect(row.number).toMatch(/^DX-/);
  });

  it("cannot be born approved or in the name of somebody else", async () => {
    const [row] = await database.as<Row>(
      staff,
      `insert into public.purchase_requests
         (title, items, status, total_amount, created_by_name, decided_by_name)
       values ('Mua', $1, 'approved', 1, 'Sếp', 'Sếp') returning *`,
      [JSON.stringify([ITEM])],
    );
    expect(row).toMatchObject({
      status: "pending",
      total_amount: 212_503,
      created_by_name: "buong@example.com",
      decided_by_name: null,
    });
    await expect(
      database.as(
        staff,
        "insert into public.purchase_requests (title, items, created_by) values ('Mua', $1, $2)",
        [JSON.stringify([ITEM]), manager],
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it.each([
    ["no items", []],
    ["not a list", { name: "x" }],
    ["no name", [{ ...ITEM, name: " " }]],
    ["no quantity", [{ ...ITEM, quantity: 0 }]],
    ["a negative price", [{ ...ITEM, unit_price: -1 }]],
    ["a script as link", [{ ...ITEM, url: "javascript:alert(1)" }]],
    ["a script as picture", [{ ...ITEM, image_url: "data:text/html,x" }]],
    ["a missing key", [{ name: "Khăn", quantity: 1 }]],
  ])("refuses %s", async (_, items) => {
    await expect(add(staff, items)).rejects.toThrow(/chưa hợp lệ/);
  });

  it("is for staff only", async () => {
    await expect(add(guest)).rejects.toThrow(/row-level security/);
    await add(staff);
    const count = "select count(*)::int as n from public.purchase_requests";
    expect(await database.as(guest, count)).toEqual([{ n: 0 }]);
    const [{ n }] = await database.as<{ n: number }>(other, count);
    expect(n).toBeGreaterThan(0);
    await expect(database.as(null, count)).rejects.toThrow(/permission denied/);
  });

  it("can be changed by who wrote it and by a manager", async () => {
    const { id } = await add(staff);
    expect(await update(other, id, "title = 'X'")).toHaveLength(0);
    expect(await remove(other, id)).toHaveLength(0);
    expect((await update(staff, id, "title = 'A'"))[0].version).toBe(2);
    const [row] = await update(
      manager,
      id,
      `title = 'B', number = 'X', created_by = '${other}', version = 1`,
    );
    expect(row).toMatchObject({ version: 3, created_by: staff });
    expect(row.number).toMatch(/^DX-/);
    expect(await remove(staff, id)).toHaveLength(1);
  });
});

describe("deciding", () => {
  it("is up to a manager", async () => {
    const { id } = await add(staff);
    for (const set of [
      "status = 'approved'",
      "status = 'rejected', decision_note = 'x'",
    ]) {
      await expect(update(staff, id, set)).rejects.toThrow(/Chỉ quản lý/);
    }
    const [row] = await update(manager, id, "status = 'approved'");
    expect(row).toMatchObject({
      status: "approved",
      decided_by_name: "quan-ly@example.com",
    });
    await expect(update(staff, id, "status = 'pending'")).rejects.toThrow(
      /Chỉ quản lý/,
    );
    // The signature stays that of the manager.
    const [same] = await update(staff, id, "decided_by_name = 'Tôi'");
    expect(same.decided_by_name).toBe("quan-ly@example.com");
  });

  it("keeps an approved request as it was approved", async () => {
    const { id } = await add(staff);
    await update(manager, id, "status = 'approved'");
    for (const user of [staff, manager]) {
      await expect(update(user, id, "title = 'Khác'")).rejects.toThrow(
        /đã duyệt nên không sửa được/,
      );
    }
    expect(await remove(staff, id)).toHaveLength(0);
    const [open] = await update(manager, id, "status = 'pending'");
    expect(open).toMatchObject({ status: "pending", decided_by_name: null });
    expect(await update(staff, id, "title = 'Khác'")).toHaveLength(1);
  });

  it("needs a reason to reject, and asks again after a change", async () => {
    const { id } = await add(staff);
    await expect(update(manager, id, "status = 'rejected'")).rejects.toThrow(
      /rejected_needs_note/,
    );
    await update(manager, id, "status = 'rejected', decision_note = 'Đắt'");
    const [row] = await update(staff, id, "title = 'Rẻ hơn'");
    expect(row).toMatchObject({ status: "pending", decision_note: null });
    // A change and its approval in one go would skip the check.
    const [both] = await update(
      manager,
      id,
      "title = 'Khác nữa', status = 'approved'",
    );
    expect(both.status).toBe("pending");
  });
});
