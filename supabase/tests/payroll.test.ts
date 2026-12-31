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
  pay: Record<
    string,
    {
      salary: number | null;
      daily_wage: number | null;
      half_day: boolean;
      days_off: number | null;
    }
  >;
  carried: Record<string, number>;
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
  expect(await terms("2023-12-01")).toEqual({
    rules: null,
    pay: {},
    carried: {},
  });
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
    carried: {},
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

/** Days off that were not taken (FR-H17). Minh works from January 2025 on. */
let worker: string;
const daysOff = async (month: string, user = manager) =>
  (await terms(month, user)).carried?.[worker] ?? 0;
/** Marks a whole month: `symbols` for the first days, "X" for the rest. */
const markMonth = async (month: string, symbols: string[], leaveOut = 0) =>
  run(
    `select public.save_attendance($1::date, (
      select jsonb_agg(jsonb_build_object(
          'employee_id', $2::text,
          'work_date', d::date,
          'version', coalesce((
            select version from public.attendance_days a
              where a.employee_id = $2::uuid and a.work_date = d::date), 0),
          'code_id', (
            select id from public.attendance_codes
              where code = coalesce(($3::text[])[extract(day from d)::integer], 'X'))))
        from generate_series($1::date, $1::date + interval '1 month' - interval '1 day',
          interval '1 day') d
        where extract(day from d) > $4::integer))`,
    [month, worker, symbols, leaveOut],
  );

it("leaves no days off before they are paid", async () => {
  const [row] = await run<{ id: string }>(
    `insert into public.employees (full_name, department_id, start_date)
      select 'Minh', id, '2025-01-01' from public.departments where name = 'Ao tôm'
      returning id`,
  );
  worker = row.id;
  await run(
    `insert into public.employee_pay (employee_id, from_month, monthly_salary)
      values ($1, '2025-01-01', 1)`,
    [worker],
  );
  await markMonth("2025-01-01", []);
  expect(await daysOff("2025-02-01")).toBe(0);
  await run(
    `insert into public.payroll_rules (from_month, days_off, days_off_paid, hours_per_day,
      ot_normal, ot_rest_day, ot_holiday) values ('2025-02-01', 2, true, 8, 1, 1, 1)`,
  );
  // January still has the older rules: nothing is brought into February.
  expect(await daysOff("2025-02-01")).toBe(0);
});

it("brings the days off that were not taken into the next month only", async () => {
  await markMonth("2025-02-01", ["OFF"]);
  expect(await daysOff("2025-03-01")).toBe(1);
  // A second month without a day off: its own two, not three.
  await markMonth("2025-03-01", []);
  expect(await daysOff("2025-04-01")).toBe(2);
  await markMonth("2025-04-01", ["OFF", "X/2"]);
  expect(await daysOff("2025-05-01")).toBe(0.5);
  await markMonth("2025-05-01", ["OFF", "OFF", "OFF"]);
  expect(await daysOff("2025-06-01")).toBe(0);
  // Sick, unpaid and unexcused days take nothing from them.
  await markMonth("2025-05-01", ["O", "KP"]);
  expect(await daysOff("2025-06-01")).toBe(2);
  expect(await daysOff("2025-06-01", receptionist)).toBe(0);
});

it("leaves nothing from a month with a day that is not marked, or not worked here", async () => {
  await markMonth("2025-06-01", [], 1);
  expect(await daysOff("2025-07-01")).toBe(0);
  await markMonth("2025-06-01", ["OFF"]);
  expect(await daysOff("2025-07-01")).toBe(1);
  const start = (day: string) =>
    run("update public.employees set start_date = $2 where id = $1", [
      worker,
      day,
    ]);
  await start("2024-12-01");
  expect(await daysOff("2025-02-01")).toBe(0);
  await start("2025-01-01");
  // With a number of days off of their own.
  await run(
    `insert into public.employee_pay (employee_id, from_month, monthly_salary, days_off)
      values ($1, '2025-06-01', 1, 4)`,
    [worker],
  );
  expect(await daysOff("2025-07-01")).toBe(3);
});

it("uses the rules and pay that a closed month was paid with", async () => {
  await run("select public.close_attendance('2025-06-01')");
  await run(
    `update public.employee_pay set days_off = 10
      where employee_id = $1 and from_month = '2025-06-01'`,
    [worker],
  );
  expect(await daysOff("2025-07-01")).toBe(3);
  await run("select public.reopen_attendance('2025-06-01', 'sai công')");
  expect(await daysOff("2025-07-01")).toBe(9);
});

/** Pay by the day (FR-H18). */
it("keeps a salary for the month or a wage for the day, never both or neither", async () => {
  const pay = (month: string, salary: unknown, wage: unknown, off: unknown) =>
    run(
      `insert into public.employee_pay
        (employee_id, from_month, monthly_salary, daily_wage, days_off)
        values ($1, $2, $3, $4, $5)`,
      [worker, month, salary, wage, off],
    );
  await expect(pay("2025-08-01", 1, 1, null)).rejects.toThrow(/one_way/);
  await expect(pay("2025-08-01", null, null, null)).rejects.toThrow(/one_way/);
  await expect(pay("2025-08-01", null, 1, 0)).rejects.toThrow(/daily_days_off/);
  await expect(pay("2025-08-01", null, 10_000_001, null)).rejects.toThrow(
    /daily_wage/,
  );
  await pay("2025-08-01", null, 240_000, null);
  expect((await terms("2025-08-01")).pay[worker]).toMatchObject({
    salary: null,
    daily_wage: 240_000,
    days_off: null,
  });
  // The months before keep the salary, and the others their own.
  expect((await terms("2025-07-01")).pay[worker]).toMatchObject({
    salary: 1,
    daily_wage: null,
  });
});

it("leaves days off only from pay that has some (FR-H18, FR-H20)", async () => {
  const daysOffPaid = (days: number | null) =>
    run(
      `update public.employee_pay set days_off = $2
        where employee_id = $1 and from_month = '2025-08-01'`,
      [worker, days],
    );
  await markMonth("2025-08-01", ["OFF"]);
  expect(await daysOff("2025-09-01")).toBe(0);
  await daysOffPaid(3);
  expect((await terms("2025-08-01")).pay[worker]).toMatchObject({
    daily_wage: 240_000,
    days_off: 3,
  });
  expect(await daysOff("2025-09-01")).toBe(2);
  await daysOffPaid(null);
});

it("keeps the daily wage of a closed month", async () => {
  await run("select public.close_attendance('2025-08-01')");
  await run(
    `update public.employee_pay set daily_wage = 300000
      where employee_id = $1 and from_month = '2025-08-01'`,
    [worker],
  );
  expect((await terms("2025-08-01")).pay[worker].daily_wage).toBe(240_000);
  expect((await terms("2025-09-01")).pay[worker].daily_wage).toBe(300_000);
});

/** One session a day (FR-H19). */
it("has a wage for the session, never a salary", async () => {
  const session = (month: string, amount: string) =>
    run(
      `insert into public.employee_pay (employee_id, from_month, ${amount}, half_day)
        values ($1, $2, 140000, true)`,
      [worker, month],
    );
  await session("2025-10-01", "daily_wage");
  expect((await terms("2025-10-01")).pay[worker]).toMatchObject({
    salary: null,
    daily_wage: 140_000,
    half_day: true,
    days_off: null,
  });
  await markMonth("2025-10-01", ["OFF", ...Array(30).fill("X/2")]);
  expect(await daysOff("2025-11-01")).toBe(0);
  // Given two sessions off: one was taken, the other one is half a day.
  await run(
    `update public.employee_pay set days_off = 2
      where employee_id = $1 and from_month = '2025-10-01'`,
    [worker],
  );
  expect(await daysOff("2025-11-01")).toBe(0.5);
  await expect(session("2025-12-01", "monthly_salary")).rejects.toThrow(
    /half_day_wage/,
  );
});

it("turns a salary for one session a day into a wage for the session", async () => {
  const old = await createDatabase({
    before: "20261231060000_pay_by_the_session.sql",
  });
  const user = await old.createUser("quan-ly", "manager");
  const [{ id }] = await old.as<{ id: string }>(
    user,
    `insert into public.employees (full_name, department_id, start_date)
      select 'Sáu', id, '2025-01-01' from public.departments where name = 'Ao tôm'
      returning id`,
  );
  const add = (month: string, salary: number, half: boolean, off: unknown) =>
    old.as(
      user,
      `insert into public.employee_pay
        (employee_id, from_month, monthly_salary, half_day, days_off)
        values ($1, $2, $3, $4, $5)`,
      [id, month, salary, half, off],
    );
  await add("2025-01-01", 6_000_000, false, 0);
  await add("2025-02-01", 6_000_000, true, null);
  await add("2025-03-01", 6_000_001, true, 0);
  await old.migrate();
  const { rows } = await old.db.query(
    `select monthly_salary::int, daily_wage::int, half_day, days_off::int
      from public.employee_pay order by from_month`,
  );
  expect(rows).toEqual([
    // A salary for whole days stays as it is.
    {
      monthly_salary: 6_000_000,
      daily_wage: null,
      half_day: false,
      days_off: 0,
    },
    {
      monthly_salary: null,
      daily_wage: 100_000,
      half_day: true,
      days_off: null,
    },
    {
      monthly_salary: null,
      daily_wage: 100_000,
      half_day: true,
      days_off: null,
    },
  ]);
  await old.db.close();
}, 60_000);
