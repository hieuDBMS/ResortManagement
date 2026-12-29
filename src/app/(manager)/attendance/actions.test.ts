import { beforeEach, expect, it, vi } from "vitest";

import {
  addCode,
  addHoliday,
  closeMonth,
  deleteEmployee,
  reopenMonth,
  saveEmployee,
  saveMarks,
  saveRules,
  saveSalaries,
  setCodeInUse,
} from "@/app/(manager)/attendance/actions";
import { ATTENDANCE_NO_PERMISSION } from "@/lib/attendance/errors";
import { ATTENDANCE_TAG } from "@/lib/cache";
import { codeId, id } from "@/test/attendance-fixtures";
import {
  argOf,
  fakeClient,
  fakeQuery,
  type FakeClient,
} from "@/test/fake-supabase";

let server: FakeClient;
vi.mock("@/lib/supabase/server", () => ({ createClient: () => server }));
vi.mock("server-only", () => ({}));
const updateTag = vi.fn();
vi.mock("next/cache", () => ({ updateTag: (tag: string) => updateTag(tag) }));

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};
const PERSON = {
  full_name: "Lan",
  department_id: id(50),
  start_date: "2026-12-01",
};
const CHANGES = [
  {
    employee_id: id(1),
    work_date: "2026-12-01",
    version: 0,
    code_id: codeId("X"),
  },
];

const RULES = {
  month: "2026-11",
  days_off: "2",
  hours_per_day: "8",
  ot_normal: "1,5",
  ot_rest_day: "2",
  ot_holiday: "3",
  days_off_paid: "yes",
};
const SALARIES = [
  {
    employee_id: id(1),
    monthly_salary: 7_000_000,
    daily_wage: null,
    half_day: true,
    days_off: null,
  },
  {
    employee_id: id(2),
    monthly_salary: null,
    daily_wage: 240_000,
    half_day: false,
    days_off: null,
  },
];

beforeEach(() => updateTag.mockClear());

it("lets only managers write", async () => {
  server = fakeClient({ isManager: false });
  for (const state of [
    await saveEmployee(form(PERSON)),
    await deleteEmployee(id(1)),
    await addHoliday(form({ day: "2026-09-02", holiday_name: "Quốc khánh" })),
    await addCode(
      form({ code: "TS", name: "Thai sản", category: "sick", work_days: "0" }),
    ),
    await setCodeInUse(codeId("X"), false),
    await saveMarks("2026-12", CHANGES),
    await closeMonth("2026-12"),
    await reopenMonth("2026-12", "sai"),
    await saveRules(form(RULES)),
    await saveSalaries("2026-11", SALARIES),
  ]) {
    expect(state).toEqual({ message: ATTENDANCE_NO_PERMISSION });
  }
  expect(server.from).not.toHaveBeenCalled();
  expect(updateTag).not.toHaveBeenCalled();
});

it("adds an employee once, also when the answer was lost", async () => {
  const query = fakeQuery({
    error: { code: "23505", message: 'violates "employees_pkey"' },
  });
  server = fakeClient({ isManager: true, queries: [query] });
  expect(
    await saveEmployee(form({ ...PERSON, request_id: id(9) })),
  ).toMatchObject({ ok: true, id: id(9) });
  expect(argOf(query, "insert")).toMatchObject({ id: id(9) });
});

it("explains why an employee with attendance stays", async () => {
  server = fakeClient({
    isManager: true,
    queries: [fakeQuery({ error: { code: "23503", message: "fk" } })],
  });
  expect((await deleteEmployee(id(1))).message).toMatch(/ngày làm cuối/);
});

it("saves marks, and tells about those of somebody else", async () => {
  server = fakeClient({
    isManager: true,
    rpc: { save_attendance: { data: { saved: 1 } } },
  });
  expect(await saveMarks("2026-12", CHANGES)).toMatchObject({ ok: true });
  expect(server.rpc).toHaveBeenCalledWith(
    "save_attendance",
    expect.objectContaining({ p_month: "2026-12-01" }),
  );
  expect(updateTag).toHaveBeenCalledWith(ATTENDANCE_TAG);

  server = fakeClient({
    isManager: true,
    rpc: { save_attendance: { data: { conflicts: 1 } } },
  });
  const state = await saveMarks("2026-12", CHANGES);
  expect(state.ok).toBeUndefined();
  expect(state.message).toMatch(/Chưa lưu/);
});

it("does not ask the database for nonsense", async () => {
  server = fakeClient({ isManager: true });
  await saveMarks("2026-13", CHANGES);
  await saveMarks("2026-11", CHANGES);
  await reopenMonth("2026-12", "  ");
  expect(server.rpc).not.toHaveBeenCalled();
});

it("saves rules and salaries from the month on, also when sent twice", async () => {
  const rules = fakeQuery();
  const pay = fakeQuery();
  server = fakeClient({ isManager: true, queries: [rules, pay] });
  expect(await saveRules(form(RULES))).toMatchObject({ ok: true });
  expect(rules.calls[0]).toEqual([
    "upsert",
    expect.objectContaining({
      from_month: "2026-11-01",
      ot_normal: 1.5,
      days_off_paid: true,
    }),
    { onConflict: "from_month" },
  ]);
  expect(await saveSalaries("2026-11", SALARIES)).toMatchObject({ ok: true });
  expect(pay.calls[0]).toEqual([
    "upsert",
    SALARIES.map((row) => ({ ...row, from_month: "2026-11-01" })),
    { onConflict: "employee_id,from_month" },
  ]);
  expect(updateTag).toHaveBeenCalledTimes(2);
  expect((await saveSalaries("2026-11", [])).message).toMatch(/không hợp lệ/);
});
