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
  unused_day_off_rate: 0,
};

/** November 2026 (30 days) is over. `days`: symbols of the first days, "X" for the rest. */
function november(
  days: string[],
  {
    more = {},
    salary = 9_000_000 as number | null,
    own = null as number | null,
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
          salary === null
            ? {}
            : { [id(1)]: { salary, days_off: own, from_month: "2026-11-01" } },
      },
    }),
  );
  return { payroll, row: payroll.groups[0].rows[0] };
}

describe("pay of a month", () => {
  it("is the whole salary for a whole month of work", () => {
    expect(november([]).row.pay?.total).toBe(9_000_000);
  });

  it("does not pay days off, also within the allowance (FR-H11)", () => {
    const { row } = november(["OFF", "OFF"]);
    expect(row).toMatchObject({ off: 2, over: 0, paidDays: 28 });
    expect(row.pay?.total).toBe(8_400_000);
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

  it("pays unused days off only when asked, for a whole month that is over", () => {
    const more = { unused_day_off_rate: 1 };
    expect(november(["OFF"]).row.pay?.unused).toBe(0);
    expect(november(["OFF"], { more }).row.pay?.unused).toBe(300_000);
    expect(november([], { more, today: "2026-11-29" }).row.pay?.unused).toBe(0);
    expect(
      november([], { more, person: { start_date: "2026-11-02" } }).row.pay
        ?.unused,
    ).toBe(0);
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
      unused_day_off_rate: "0",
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
    expect(parseRules(form({})).data).toEqual(rules);
  });

  it("refuse empty and impossible numbers", () => {
    expect(parseRules(form({ days_off: "" })).errors).toHaveProperty(
      "days_off",
    );
    expect(parseRules(form({ ot_normal: "11" })).errors).toHaveProperty(
      "ot_normal",
    );
  });

  it("refuse salaries that make no sense", () => {
    const row = { employee_id: id(1), monthly_salary: 1, days_off: null };
    expect(readSalaries([row])).toEqual([row]);
    for (const wrong of [
      [],
      [row, row],
      [{ ...row, monthly_salary: -1 }],
      [{ ...row, monthly_salary: 1.5 }],
      [{ ...row, monthly_salary: null }],
      [{ ...row, days_off: 32 }],
      [{ ...row, employee_id: "x" }],
    ]) {
      expect(readSalaries(wrong)).toBeNull();
    }
  });
});

it("writes an Excel file with the same amounts", async () => {
  const { payroll } = november(["OFF", "OFF", "OFF"]);
  const file = await writeXlsxFile([payrollSheet(payroll)], {
    features: [sheetXmlFeature],
  }).toBuffer();
  const [{ data }] = await readXlsxFile(Buffer.from(file));
  expect(data[0][0]).toBe("BẢNG LƯƠNG THÁNG 11/2026");
  const person = data.find((row) => row[2] === "Lan")!;
  expect(person.slice(3, 8)).toEqual([9_000_000, 27, 0, 1, 27]);
  expect(person[14]).toBe(8_100_000);
  expect(data.at(-1)![14]).toBe(8_100_000);
});

describe("the steps of a person's pay (FR-H16)", () => {
  it("counts the days of each symbol, with the work and pay they make", () => {
    const { row } = november(["X/2", "X/2", "X/2", "OFF", "P"]);
    expect(row.marks).toEqual([
      { code: "X", name: "Đủ công", count: 25, work: 25, paid: 25 },
      { code: "X/2", name: "Nửa công", count: 3, work: 1.5, paid: 1.5 },
      { code: "P", name: "Nghỉ phép năm", count: 1, work: 0, paid: 1 },
      { code: "OFF", name: "Ngày nghỉ", count: 1, work: 0, paid: 0 },
    ]);
  });
});
