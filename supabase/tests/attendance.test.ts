// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createDatabase } from "./database";

/** Who may mark attendance, and what a closed month refuses (FR-H01 to FR-H08, ADR 0016). */

let database: Awaited<ReturnType<typeof createDatabase>>;
let manager: string;
let receptionist: string;
let department: string;
const code: Record<string, string> = {};

type Change = {
  employee_id: string;
  work_date: string;
  version: number;
  code_id: string | null;
  overtime_minutes?: number;
  overtime_kind?: string;
  note?: string;
};
type Text = string | null;
type Day = [number, string, number, Text, Text, Text, Text, number];
type Month = {
  closed_by_name: string | null;
  people: Array<{ full_name: string; department: string }> | null;
  reopen_reason: string | null;
  days: Record<string, Day[]>;
};

beforeAll(async () => {
  database = await createDatabase();
  manager = await database.createUser("quan-ly", "manager");
  receptionist = await database.createUser("le-tan", "receptionist");
  const { rows } = await database.db.query<{ id: string }>(
    "select id from public.departments where code = 'HK'",
  );
  department = rows[0].id;
  const codes = await database.db.query<{ id: string; code: string }>(
    "select id, code from public.attendance_codes",
  );
  for (const row of codes.rows) code[row.code] = row.id;
}, 60_000);
afterAll(() => database.db.close());

const run = (sql: string, params: unknown[] = [], user = manager) =>
  database.as(user, sql, params);
const hire = async (name: string, start: string, end: string | null = null) =>
  (
    await database.as<{ id: string; code: string }>(
      manager,
      `insert into public.employees (full_name, department_id, start_date, end_date)
        values ($1, $2, $3, $4) returning id, code`,
      [name, department, start, end],
    )
  )[0];
const save = async (month: string, changes: Change[], user = manager) =>
  (
    await database.as<{ r: { saved?: number; conflicts?: number } }>(
      user,
      "select public.save_attendance($1, $2) as r",
      [month, JSON.stringify(changes)],
    )
  )[0].r;
const read = async (month: string, user = manager) =>
  (
    await database.as<{ r: Month }>(
      user,
      "select public.attendance_month($1) as r",
      [month],
    )
  )[0].r;
const mark = (
  employee_id: string,
  work_date: string,
  symbol: string | null,
  version = 0,
  more: Partial<Change> = {},
): Change => ({
  employee_id,
  work_date,
  version,
  code_id: symbol && code[symbol],
  ...more,
});

describe("employees", () => {
  it("are numbered by themselves and need no account", async () => {
    const first = await hire("Lan", "2020-01-01", "2020-01-01");
    const second = await hire("Lan", "2020-01-01", "2020-01-01");
    expect(first.code).toMatch(/^NV\d{3}$/);
    expect(Number(second.code.slice(2))).toBe(Number(first.code.slice(2)) + 1);
  });

  it("are for managers only", async () => {
    expect(
      await run("select id from public.employees", [], receptionist),
    ).toHaveLength(0);
    await expect(
      run(
        "insert into public.employees (full_name, department_id, start_date) values ('A', $1, '2026-01-01')",
        [department],
        receptionist,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("cannot leave before a marked day, or be deleted after it", async () => {
    const { id } = await hire("Hoa", "2024-01-01", "2024-01-31");
    await save("2024-01-01", [mark(id, "2024-01-20", "X")]);
    await expect(
      run("update public.employees set end_date = '2024-01-19' where id = $1", [
        id,
      ]),
    ).rejects.toThrow(/20\/01\/2024/);
    await expect(
      run("delete from public.employees where id = $1", [id]),
    ).rejects.toThrow(/foreign key/);
  });
});

describe("marking days", () => {
  it("saves, changes and clears", async () => {
    const { id } = await hire("Minh", "2025-03-01", "2025-03-31");
    const overtime = { overtime_minutes: 90, overtime_kind: "normal" };
    expect(
      await save("2025-03-01", [
        mark(id, "2025-03-01", "X", 0, overtime),
        mark(id, "2025-03-02", "OFF"),
      ]),
    ).toEqual({ saved: 2 });
    const [first, second] = (await read("2025-03-15")).days[id];
    expect(first.slice(0, 4)).toEqual([1, code.X, 90, "normal"]);
    await save("2025-03-01", [
      mark(id, "2025-03-01", "P", first[7]),
      mark(id, "2025-03-02", null, second[7]),
    ]);
    const after = (await read("2025-03-01")).days[id];
    expect(after).toHaveLength(1);
    expect(after[0][1]).toBe(code.P);
  });

  it("saves nothing over a change that was not seen", async () => {
    const { id } = await hire("Tú", "2025-04-01", "2025-04-30");
    await save("2025-04-01", [mark(id, "2025-04-01", "X")]);
    expect(
      await save("2025-04-01", [
        mark(id, "2025-04-01", "P"),
        mark(id, "2025-04-02", "X"),
      ]),
    ).toEqual({ conflicts: 1 });
    expect((await read("2025-04-01")).days[id]).toHaveLength(1);
  });

  it("notices a day that was cleared and marked again", async () => {
    const { id } = await hire("Ba", "2025-05-01", "2025-05-31");
    await save("2025-05-01", [mark(id, "2025-05-01", "X")]);
    const seen = (await read("2025-05-01")).days[id][0][7];
    await save("2025-05-01", [mark(id, "2025-05-01", null, seen)]);
    await save("2025-05-01", [mark(id, "2025-05-01", "K")]);
    expect(
      await save("2025-05-01", [mark(id, "2025-05-01", "P", seen)]),
    ).toEqual({ conflicts: 1 });
  });

  it("may be sent twice", async () => {
    const { id } = await hire("Sáu", "2025-06-01", "2025-06-30");
    const changes = [mark(id, "2025-06-01", "X", 0, { note: "đổi ca" })];
    await save("2025-06-01", changes);
    const before = await read("2025-06-01");
    expect(await save("2025-06-01", changes)).toEqual({ saved: 1 });
    expect(await read("2025-06-01")).toEqual(before);
  });

  it("refuses days outside employment or the month, and work to come", async () => {
    const { id } = await hire("Năm", "2025-07-10", "2999-01-01");
    await expect(
      save("2025-07-01", [mark(id, "2025-07-09", "X")]),
    ).rejects.toThrow(/không làm việc/);
    await expect(
      save("2025-07-01", [mark(id, "2025-08-01", "X")]),
    ).rejects.toThrow(/không thuộc tháng/);
    await expect(
      save("2999-01-01", [mark(id, "2999-01-01", "X")]),
    ).rejects.toThrow(/chưa tới/);
    // Leave can be planned.
    expect(await save("2999-01-01", [mark(id, "2999-01-01", "P")])).toEqual({
      saved: 1,
    });
  });

  it("is for managers, and only through the function", async () => {
    const { id } = await hire("Bảy", "2025-09-01", "2025-09-30");
    const change = [mark(id, "2025-09-01", "X")];
    await expect(save("2025-09-01", change, receptionist)).rejects.toThrow(
      /Chỉ quản lý/,
    );
    await save("2025-09-01", change);
    expect((await read("2025-09-01", receptionist)).days).toEqual({});
    await expect(
      run("delete from public.attendance_days where employee_id = $1", [id]),
    ).rejects.toThrow(/permission denied/);
    await expect(
      run("select public.lock_attendance_month('2025-09-01')"),
    ).rejects.toThrow(/permission denied/);
  });
});

it("keeps what a used symbol is worth", async () => {
  const { id } = await hire("Tám", "2025-10-01", "2025-10-31");
  await save("2025-10-01", [mark(id, "2025-10-01", "CT")]);
  const set = (what: string) =>
    run(`update public.attendance_codes set ${what} where code = 'CT'`);
  await expect(set("work_days = 0.5")).rejects.toThrow(/không đổi cách tính/);
  await set("name = 'Đi công tác'");
});

describe("closing a month", () => {
  it("needs every day, then refuses changes until it is opened again", async () => {
    const close = () => run("select public.close_attendance('2023-02-01')");
    const { id } = await hire("Chín", "2023-02-27", "2023-03-31");
    await save("2023-02-01", [mark(id, "2023-02-27", "X")]);
    await expect(close()).rejects.toThrow(/Còn 1 ngày/);
    await save("2023-02-01", [mark(id, "2023-02-28", "OFF")]);
    await close();

    // The closed month keeps the employee as they were.
    await run("update public.employees set full_name = 'Mười' where id = $1", [
      id,
    ]);
    const month = await read("2023-02-01");
    expect(month.closed_by_name).toBe("quan-ly@example.com");
    const chin = month.people?.find((p) => p.full_name === "Chín");
    expect(chin?.department).toBe("Buồng phòng");

    const change = [mark(id, "2023-02-27", "K", month.days[id][0][7])];
    await expect(save("2023-02-01", change)).rejects.toThrow(/đã chốt/);
    const reopen = (reason: string, user = manager) =>
      run("select public.reopen_attendance('2023-02-01', $1)", [reason], user);
    await expect(reopen(" ")).rejects.toThrow(/lý do/);
    await expect(reopen("x", receptionist)).rejects.toThrow(/Chỉ quản lý/);
    await reopen("sai công");
    expect(await save("2023-02-01", change)).toEqual({ saved: 1 });
    expect((await read("2023-02-01")).reopen_reason).toBe("sai công");
  });

  it("waits for the end of the month", async () => {
    await expect(
      run("select public.close_attendance('2999-05-01')"),
    ).rejects.toThrow(/chưa hết/);
  });
});
