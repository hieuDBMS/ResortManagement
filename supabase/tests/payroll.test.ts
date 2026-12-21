// @vitest-environment node
import { afterAll, beforeAll, expect, it } from "vitest";

import { createDatabase } from "./database";

/** Which salary and rules hold in a month, and who sees them (FR-H11 to FR-H14, ADR 0017). */

let database: Awaited<ReturnType<typeof createDatabase>>;
let manager: string;
let receptionist: string;
let employee: string;

type Terms = {
  rules: { days_off: number; ot_normal: number } | null;
  pay: Record<string, { salary: number; days_off: number | null }>;
};
const run = <T>(sql: string, params: unknown[] = [], user = manager) =>
  database.as<T>(user, sql, params);
const terms = async (month: string, user = manager) =>
  (
    await run<{ r: Terms }>(
      "select public.payroll_month($1) as r",
      [month],
      user,
    )
  )[0].r;
const setPay = (month: string, salary: number, user = manager) =>
  run(
    `insert into public.employee_pay (employee_id, from_month, monthly_salary)
      values ($1, $2, $3)
      on conflict (employee_id, from_month) do update set monthly_salary = excluded.monthly_salary`,
    [employee, month, salary],
    user,
  );
const setRules = (month: string, daysOff: number) =>
  run(
    `insert into public.payroll_rules (from_month, days_off, hours_per_day, ot_normal,
      ot_rest_day, ot_holiday, unused_day_off_rate) values ($1, $2, 8, 1.5, 2, 3, 0)`,
    [month, daysOff],
  );

beforeAll(async () => {
  database = await createDatabase();
  manager = await database.createUser("quan-ly", "manager");
  receptionist = await database.createUser("le-tan", "receptionist");
  const [row] = await run<{ id: string }>(
    `insert into public.employees (full_name, department_id, start_date, end_date)
      select 'Lan', id, '2024-01-31', '2024-02-01' from public.departments where name = 'Ao tôm'
      returning id`,
  );
  employee = row.id;
}, 60_000);
afterAll(() => database.db.close());

it("holds from a month on, and never before it", async () => {
  await setRules("2024-01-01", 2);
  await setPay("2024-01-01", 6_000_000);
  await setPay("2024-03-01", 7_000_000);
  expect(await terms("2023-12-01")).toEqual({ rules: null, pay: {} });
  expect((await terms("2024-02-15")).pay[employee].salary).toBe(6_000_000);
  expect((await terms("2024-05-01")).pay[employee].salary).toBe(7_000_000);
  expect((await terms("2024-05-01")).rules).toMatchObject({
    days_off: 2,
    ot_normal: 1.5,
  });
});

it("is for managers only", async () => {
  expect(await terms("2024-02-01", receptionist)).toEqual({
    rules: null,
    pay: {},
  });
  await expect(setPay("2024-04-01", 1, receptionist)).rejects.toThrow(
    /row-level security/,
  );
});

it("keeps salaries and rules of a closed month until it is opened again", async () => {
  await run("select public.save_attendance('2024-01-01', $1)", [
    JSON.stringify([
      {
        employee_id: employee,
        work_date: "2024-01-31",
        version: 0,
        code_id: (
          await run<{ id: string }>(
            "select id from public.attendance_codes where code = 'X'",
          )
        )[0].id,
      },
    ]),
  ]);
  await run("select public.close_attendance('2024-01-01')");
  await setPay("2024-01-01", 9_000_000);
  expect((await terms("2024-01-01")).pay[employee].salary).toBe(6_000_000);
  expect((await terms("2024-02-01")).pay[employee].salary).toBe(9_000_000);
  await run("select public.reopen_attendance('2024-01-01', 'sai lương')");
  expect((await terms("2024-01-01")).pay[employee].salary).toBe(9_000_000);
});
