// @vitest-environment node
import { Buffer } from "node:buffer";

import readXlsxFile from "read-excel-file/node";
import { describe, expect, it } from "vitest";
import writeXlsxFile from "write-excel-file/node";

import { allowanceOf, payrollOf } from "@/lib/attendance/payroll";
import {
  parseRules,
  readDecimal,
  readSalaries,
} from "@/lib/attendance/payroll-forms";
import { payrollSheet } from "@/lib/attendance/payroll-workbook";
import type { PayrollRules } from "@/lib/attendance/types";
import { sheetXmlFeature } from "@/lib/finance/workbook-sheet-xml";
import { day, employee, id, sheetOf } from "@/test/attendance-fixtures";

const rules: PayrollRules = {
  from_month: "2026-11-01",
  days_off: 2,
  hours_per_day: 8,
  ot_normal: 1.5,
  ot_rest_day: 2,
  ot_holiday: 3,
};

/** November 2026 (30 days) is over. `days`: symbols of the first days, "X" for the rest. */
function november(
  days: string[],
  {
    more = {},
    salary = 9_000_000 as number | null,
    wage = null as number | null,
    own = null as number | null,
    carried = 0,
    half = false,
    person = {},
    today = "2026-12-21",
    overtime = {} as Record<number, object>,
  } = {},
) {
  const payroll = payrollOf(
    sheetOf({
      month: "2026-11",
      today,
      people: [employee(1, "Lan", person)],
      days: {
        [id(1)]: Object.fromEntries(
          Array.from({ length: 30 }, (_, i) => [
            i + 1,
            day(days[i] ?? "X", 1, overtime[i + 1]),
          ]),
        ),
      },
      payroll: {
        rules: { ...rules, ...more },
        pay:
          salary === null && wage === null
            ? {}
            : {
                [id(1)]: {
                  salary: wage === null ? salary : null,
                  daily_wage: wage,
                  half_day: half,
                  days_off: own,
                  from_month: "2026-11-01",
                },
              },
        carried: carried > 0 ? { [id(1)]: carried } : {},
      },
    }),
  );
  return { payroll, row: payroll.groups[0].rows[0] };
}

describe("pay of a month", () => {
  it("is the whole salary for a whole month of work", () => {
    expect(november([]).row.pay?.total).toBe(9_000_000);
  });

  it("does not pay days off under rules without days_off_paid", () => {
    const { row } = november(["OFF", "OFF"]);
    expect(row).toMatchObject({ off: 2, over: 0, paidOff: 0, paidDays: 28 });
    expect(row.pay?.total).toBe(8_400_000);
    // Nothing is left for the next month either, whatever was brought in.
    expect(november([], { carried: 2 }).row).toMatchObject({
      carried: 0,
      saved: 0,
    });
  });

  it("marks the days off over the allowance", () => {
    const { row } = november(["OFF", "OFF", "OFF", "OFF"]);
    expect(row).toMatchObject({ off: 4, over: 2, paidDays: 26 });
    expect(row.pay?.total).toBe(7_800_000);
  });

  it("counts the free half of a half day as half a day off", () => {
    const { row } = november(Array(5).fill("X/2"));
    expect(row).toMatchObject({ off: 2.5, over: 0.5, paidDays: 27.5 });
  });

  it("takes sick and unexcused days off the pay, not out of the allowance", () => {
    const { row } = november(["O", "KP", "OFF"]);
    expect(row).toMatchObject({ off: 1, paidDays: 27 });
  });

  it("pays annual leave and holidays, unlike days off", () => {
    expect(november(["P", "L", "OFF", "OFF"]).row.pay?.total).toBe(8_400_000);
  });

  it("multiplies overtime by the rate of its kind", () => {
    const { row } = november(["X", "OFF", "L"], {
      overtime: {
        1: { overtime_minutes: 120, overtime_kind: "normal" },
        2: { overtime_minutes: 480, overtime_kind: "rest_day" },
        3: { overtime_minutes: 60, overtime_kind: "holiday" },
      },
    });
    // 9,000,000 / 30 / 8 = 37,500 an hour.
    expect(row.pay?.overtime).toBe(37_500 * (2 * 1.5 + 8 * 2 + 3));
    const doubled = november([], {
      more: { ot_normal: 2 },
      overtime: { 1: { overtime_minutes: 120, overtime_kind: "normal" } },
    });
    expect(doubled.row.pay?.overtime).toBe(150_000);
  });

  it("follows the own number of days off of a person, also 0", () => {
    expect(november(["OFF"], { own: 0 }).row).toMatchObject({
      allowance: 0,
      over: 1,
    });
  });

  it("allows two days off a month while no rules are saved", () => {
    const terms = { rules: null, pay: {} };
    expect(allowanceOf(terms, id(1))).toBe(2);
  });

  it("is unknown without a salary, never 0", () => {
    const { payroll, row } = november([], { salary: null });
    expect(row.pay).toBeNull();
    expect(payroll.sum).toMatchObject({ withoutSalary: 1, total: 0 });
    expect(november([], { salary: 0 }).row.pay?.total).toBe(0);
  });
});

describe("paid days off (FR-H11, FR-H17)", () => {
  /** 9,000,000 a month, 300,000 a day. */
  const paid = (days: string[], options: Parameters<typeof november>[1] = {}) =>
    november(days, { more: { days_off_paid: true }, ...options }).row;

  it("pays two days off a month", () => {
    const row = paid(["OFF", "OFF"]);
    expect(row).toMatchObject({ off: 2, paidOff: 2, over: 0, paidDays: 30 });
    expect(row.pay?.total).toBe(9_000_000);
  });

  it("takes a day's pay for each day more, and half of it for half a day", () => {
    expect(paid(["OFF", "OFF", "OFF"]).pay?.total).toBe(8_700_000);
    const row = paid(["OFF", "OFF", "X/2"]);
    expect(row).toMatchObject({ off: 2.5, paidOff: 2, over: 0.5 });
    expect(row.pay?.total).toBe(8_850_000);
  });

  it("pays half days out of the two days", () => {
    const row = paid(["X/2", "X/2", "X/2"]);
    expect(row).toMatchObject({ off: 1.5, over: 0, paidDays: 30 });
    expect(row.pay?.total).toBe(9_000_000);
  });

  it("pays the salary for 29 days worked out of 30, and leaves a day for the next month", () => {
    const row = paid(["OFF"]);
    expect(row).toMatchObject({ off: 1, over: 0, saved: 1, paidDays: 30 });
    expect(row.pay?.total).toBe(9_000_000);
    // Nobody is paid more than the salary for working every day.
    expect(paid([])).toMatchObject({ saved: 2, paidDays: 30 });
    expect(paid([]).pay?.total).toBe(9_000_000);
  });

  it("pays as many days off more as the month before left", () => {
    const row = paid(["OFF", "OFF", "OFF"], { carried: 1 });
    expect(row).toMatchObject({ paidOff: 3, over: 0, saved: 0 });
    expect(row.pay?.total).toBe(9_000_000);
    const more = paid(Array(4).fill("OFF"), { carried: 1 });
    expect(more).toMatchObject({ paidOff: 3, over: 1, saved: 0 });
    expect(more.pay?.total).toBe(8_700_000);
  });

  it("leaves only its own days off, never those brought in", () => {
    expect(paid([], { carried: 2 }).saved).toBe(2);
    expect(paid(["OFF"], { carried: 2 }).saved).toBe(1);
    expect(paid(["OFF", "OFF"], { carried: 2 }).saved).toBe(0);
  });

  it("leaves days only for a whole month that is over and marked", () => {
    expect(paid([], { today: "2026-11-29" }).saved).toBe(0);
    expect(paid([], { person: { start_date: "2026-11-02" } }).saved).toBe(0);
    expect(paid([], { person: { end_date: "2026-11-29" } }).saved).toBe(0);
  });

  it("still does not pay sick, unpaid and unexcused days", () => {
    const row = paid(["O", "KP"]);
    expect(row).toMatchObject({ off: 0, paidDays: 28 });
    expect(row.pay?.total).toBe(8_400_000);
  });

  it("gives somebody with own days off that number, also 0", () => {
    expect(paid(["OFF"], { own: 0 }).pay?.total).toBe(8_700_000);
    expect(paid(["OFF", "OFF", "OFF"], { own: 3 }).pay?.total).toBe(9_000_000);
  });
});

describe("a daily wage with paid days off (FR-H20)", () => {
  /** 240,000 a day and two days off a month that are paid. */
  const leave = (
    days: string[],
    options: Parameters<typeof november>[1] = {},
  ) =>
    november(days, {
      more: { days_off_paid: true },
      wage: 240_000,
      own: 2,
      ...options,
    });

  it("pays the days worked and the days off within the allowance", () => {
    // Half a day and two days off: half a day more than there is.
    const { row } = leave(["X/2", "OFF", "OFF"]);
    expect(row).toMatchObject({
      byDay: false,
      allowance: 2,
      off: 2.5,
      paidOff: 2,
      over: 0.5,
      paidDays: 29.5,
    });
    expect(row.pay?.total).toBe(29.5 * 240_000);
  });

  it("is the wage for every day of the month, however long the month is", () => {
    const month = (month: string, days: number) =>
      payrollOf(
        sheetOf({
          month,
          today: "2028-01-01",
          people: [employee(1, "Lan")],
          days: {
            [id(1)]: Object.fromEntries(
              Array.from({ length: days }, (_, i) => [
                i + 1,
                day(i < 2 ? "OFF" : "X", 1),
              ]),
            ),
          },
          payroll: {
            rules: { ...rules, days_off_paid: true },
            pay: {
              [id(1)]: {
                salary: null,
                daily_wage: 240_000,
                days_off: 2,
                from_month: "2026-11-01",
              },
            },
          },
        }),
      ).sum.total;
    expect(month("2026-12", 31)).toBe(31 * 240_000);
    expect(month("2027-02", 28)).toBe(28 * 240_000);
  });

  it("leaves the days off that were not taken, and pays leave and holidays", () => {
    expect(leave([]).row).toMatchObject({ off: 0, saved: 2, paidDays: 30 });
    expect(leave(["P", "L"]).row).toMatchObject({ leave: 2, paidDays: 30 });
    // Three days off with one left from the month before: all paid.
    expect(leave(["OFF", "OFF", "OFF"], { carried: 1 }).row).toMatchObject({
      over: 0,
      saved: 0,
      paidDays: 30,
    });
  });

  it("is counted apart from pay for the days worked only", () => {
    expect(leave([]).payroll.sum).toMatchObject({
      byDay: 0,
      wageWithDaysOff: 1,
      withoutSalary: 0,
    });
    expect(leave([], { own: null }).payroll.sum).toMatchObject({
      byDay: 1,
      wageWithDaysOff: 0,
    });
  });
});

describe("pay by the day (FR-H18)", () => {
  /** 240,000 a day, under rules that pay two days off a month. */
  const byDay = (
    days: string[],
    options: Parameters<typeof november>[1] = {},
  ) =>
    november(days, {
      more: { days_off_paid: true },
      wage: 240_000,
      ...options,
    }).row;

  it("pays each day worked, and half of it for half a day", () => {
    const row = byDay([...Array(14).fill("OFF"), "X/2", "X/2"]);
    expect(row.totals.work).toBe(15);
    expect(row).toMatchObject({ salary: null, wage: 240_000, paidDays: 15 });
    expect(row.pay?.total).toBe(3_600_000);
  });

  it("does not depend on how many days the month has", () => {
    expect(byDay([]).pay?.total).toBe(30 * 240_000);
  });

  it("pays no day off, leave or holiday, and takes nothing off for them", () => {
    const row = byDay(["OFF", "OFF", "OFF", "P", "L", "O", "KP"]);
    expect(row).toMatchObject({
      paidDays: 23,
      paidOff: 0,
      allowance: 0,
      over: 0,
    });
    expect(row.pay?.total).toBe(23 * 240_000);
  });

  it("pays overtime from the wage", () => {
    const row = byDay([], {
      overtime: { 1: { overtime_minutes: 120, overtime_kind: "normal" } },
    });
    // 240,000 / 8 = 30,000 an hour, ×1.5.
    expect(row.pay?.overtime).toBe(90_000);
  });

  it("pays nothing for a month without work, and that is a known pay", () => {
    const { payroll, row } = november(Array(30).fill("OFF"), {
      wage: 240_000,
    });
    expect(row.pay?.total).toBe(0);
    expect(payroll.sum).toMatchObject({ byDay: 1, withoutSalary: 0, over: 0 });
  });
});

describe("pay by the session (FR-H19)", () => {
  /** 150,000 for a session, one a day; "X/2" is a session. */
  const half = (days: string[], options: Parameters<typeof november>[1] = {}) =>
    november([...days, ...Array(30 - days.length).fill("X/2")], {
      more: { days_off_paid: true },
      wage: 140_000,
      half: true,
      ...options,
    });

  it("pays each session worked, however long the month is", () => {
    const { row } = half([]);
    expect(row).toMatchObject({ byDay: true, share: 0.5, paidDays: 15 });
    expect(row.pay?.total).toBe(30 * 140_000);
  });

  it("allows no day off: each one is a session's pay less", () => {
    const { row } = half(["OFF", "OFF"], { carried: 1 });
    expect(row).toMatchObject({ allowance: 0, paidOff: 0, over: 0, saved: 0 });
    // Nor any brought in from the time with a salary.
    expect(row.carried).toBe(0);
    expect(row.pay?.total).toBe(28 * 140_000);
    // Leave, holidays and other absences are not worked either.
    expect(half(["P", "L", "X/P", "O", "KP"]).row.pay?.total).toBe(
      26 * 140_000,
    );
  });

  it("pays a whole day as two sessions", () => {
    expect(half(["X", "X"]).row.pay?.total).toBe(32 * 140_000);
  });

  it("does the same in a month whose rules do not pay days off", () => {
    expect(half(["OFF"], { more: {} }).row.pay?.total).toBe(29 * 140_000);
  });

  it("pays sessions off when the person was given some (FR-H20)", () => {
    const { row } = half(["OFF", "OFF", "OFF"], { own: 2 });
    expect(row).toMatchObject({ allowance: 1, off: 1.5, over: 0.5 });
    expect(row.pay?.total).toBe(29 * 140_000);
  });

  it("is counted apart from pay by the day", () => {
    expect(half([]).payroll.sum).toMatchObject({
      bySession: 1,
      byDay: 0,
      wageWithDaysOff: 0,
      withoutSalary: 0,
    });
  });
});

describe("forms", () => {
  const form = (values: Record<string, string>) => {
    const data = new FormData();
    for (const [name, value] of Object.entries({
      month: "2026-11",
      days_off: "2",
      hours_per_day: "8",
      ot_normal: "1,5",
      ot_rest_day: "2",
      ot_holiday: "3",
      days_off_paid: "yes",
      ...values,
    })) {
      data.set(name, value);
    }
    return data;
  };

  it("read numbers as they are written in Vietnamese", () => {
    expect(readDecimal("1,5")).toBe(1.5);
    expect(readDecimal("1,55", 1)).toBeNull();
    expect(readDecimal("-1")).toBeNull();
    expect(parseRules(form({})).data).toEqual({
      ...rules,
      days_off_paid: true,
    });
    expect(parseRules(form({ days_off_paid: "no" })).data?.days_off_paid).toBe(
      false,
    );
  });

  it("refuse empty and impossible numbers", () => {
    expect(parseRules(form({ days_off: "" })).errors).toHaveProperty(
      "days_off",
    );
    expect(parseRules(form({ days_off_paid: "" })).errors).toHaveProperty(
      "days_off_paid",
    );
    expect(parseRules(form({ ot_normal: "11" })).errors).toHaveProperty(
      "ot_normal",
    );
  });

  it("refuse salaries that make no sense", () => {
    const row = {
      employee_id: id(1),
      monthly_salary: 1 as number | null,
      daily_wage: null as number | null,
      half_day: false,
      days_off: null as number | null,
    };
    const daily = { ...row, monthly_salary: null, daily_wage: 240_000 };
    expect(readSalaries([row])).toEqual([row]);
    expect(readSalaries([daily])).toEqual([daily]);
    // With paid days off (FR-H20); none of them is written one way only.
    expect(readSalaries([{ ...daily, days_off: 2 }])).toEqual([
      { ...daily, days_off: 2 },
    ]);
    expect(readSalaries([{ ...daily, days_off: 0 }])).toEqual([daily]);
    const session = { ...daily, half_day: true };
    expect(readSalaries([session])).toEqual([session]);
    for (const wrong of [
      [],
      [row, row],
      [{ ...row, monthly_salary: -1 }],
      [{ ...row, monthly_salary: 1.5 }],
      [{ ...row, monthly_salary: null }],
      [{ ...row, days_off: 32 }],
      [{ ...row, daily_wage: 1 }],
      [{ ...daily, daily_wage: 10_000_001 }],
      [{ ...daily, daily_wage: -1 }],
      [{ ...daily, days_off: 32 }],
      [{ ...daily, days_off: -1 }],
      [{ ...row, half_day: true }],
      [{ ...daily, half_day: "yes" }],
      [{ ...row, employee_id: "x" }],
    ]) {
      expect(readSalaries(wrong)).toBeNull();
    }
  });
});

it("writes an Excel file with the same amounts", async () => {
  const { payroll } = november(["OFF", "OFF", "OFF"], {
    more: { days_off_paid: true },
  });
  const file = await writeXlsxFile([payrollSheet(payroll)], {
    features: [sheetXmlFeature],
  }).toBuffer();
  const [{ data }] = await readXlsxFile(Buffer.from(file));
  expect(data[0][0]).toBe("BẢNG LƯƠNG THÁNG 11/2026");
  const person = data.find((row) => row[2] === "Lan")!;
  // Work, paid without work, over, left for the next month, paid days.
  expect(person.slice(3, 9)).toEqual([9_000_000, 27, 2, 1, 0, 29]);
  expect(person[14]).toBe(8_700_000);
  expect(data.at(-1)![14]).toBe(8_700_000);
  expect(data[2][0]).toMatch(
    /2 ngày\/tháng có lương.*nghỉ bù trong tháng sau, không cộng dồn/,
  );
});

it("counts sessions in the Excel file for who is paid by the session (FR-H19)", async () => {
  const { payroll } = november(["OFF", ...Array(29).fill("X/2")], {
    more: { days_off_paid: true },
    wage: 140_000,
    half: true,
  });
  const file = await writeXlsxFile([payrollSheet(payroll)], {
    features: [sheetXmlFeature],
  }).toBuffer();
  const [{ data }] = await readXlsxFile(Buffer.from(file));
  expect(data[2][0]).toMatch(/lương theo buổi = mức một buổi × số buổi/);
  expect(data[2][0]).not.toMatch(/lương theo ngày =/);
  const person = data.find((row) => row[2] === "Lan")!;
  // The amount times the sessions is the pay, for whoever checks it.
  expect(person.slice(3, 9)).toEqual([140_000, 29, 0, 0, 0, 29]);
  expect(person[14]).toBe(29 * 140_000);
});

it("says in the Excel file of an older month that days off are not paid", async () => {
  const file = await writeXlsxFile([payrollSheet(november(["OFF"]).payroll)], {
    features: [sheetXmlFeature],
  }).toBuffer();
  const [{ data }] = await readXlsxFile(Buffer.from(file));
  expect(data[2][0]).toMatch(/2 ngày\/tháng, không tính lương/);
  expect(data.at(-1)![14]).toBe(8_700_000);
});

it("writes a daily wage into the Excel file as one, and explains it", async () => {
  const { payroll } = november([...Array(16).fill("OFF")], {
    more: { days_off_paid: true },
    wage: 240_000,
  });
  const file = await writeXlsxFile([payrollSheet(payroll)], {
    features: [sheetXmlFeature],
  }).toBuffer();
  const [{ data }] = await readXlsxFile(Buffer.from(file));
  const person = data.find((row) => row[2] === "Lan")!;
  expect(person.slice(3, 9)).toEqual([240_000, 14, 0, 0, 0, 14]);
  expect(person[14]).toBe(3_360_000);
  expect(data[2][0]).toMatch(/lương theo ngày = mức một ngày × ngày công/);
  expect(data[2][0]).not.toMatch(/có phép/);
});

it("writes a daily wage with paid days off into the Excel file (FR-H20)", async () => {
  const { payroll } = november(["OFF", "OFF", "OFF"], {
    more: { days_off_paid: true },
    wage: 240_000,
    own: 2,
  });
  const file = await writeXlsxFile([payrollSheet(payroll)], {
    features: [sheetXmlFeature],
  }).toBuffer();
  const [{ data }] = await readXlsxFile(Buffer.from(file));
  const person = data.find((row) => row[2] === "Lan")!;
  expect(person.slice(3, 9)).toEqual([240_000, 27, 2, 1, 0, 29]);
  expect(person[14]).toBe(29 * 240_000);
  expect(data[2][0]).toMatch(
    /lương theo ngày có phép = mức một ngày × ngày tính lương/,
  );
});

describe("the steps of a person's pay (FR-H16)", () => {
  it("counts the days of each symbol, with the work and pay they make", () => {
    const { row } = november(["X/2", "X/2", "X/2", "OFF", "P"]);
    expect(row.marks).toEqual([
      { code: "X", name: "Đủ công", count: 25, work: 25, paid: 25, off: 0 },
      {
        code: "X/2",
        name: "Nửa công",
        count: 3,
        work: 1.5,
        paid: 1.5,
        off: 1.5,
      },
      { code: "P", name: "Nghỉ phép năm", count: 1, work: 0, paid: 1, off: 0 },
      { code: "OFF", name: "Ngày nghỉ", count: 1, work: 0, paid: 0, off: 1 },
    ]);
  });
});
