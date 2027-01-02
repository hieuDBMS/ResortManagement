import { describe, expect, it } from "vitest";

import { payDue } from "@/lib/attendance/pay-due";
import { payrollOf } from "@/lib/attendance/payroll";
import type {
  AttendanceSheet,
  PayrollRules,
  PersonPay,
} from "@/lib/attendance/types";
import { day, employee, id, sheetOf } from "@/test/attendance-fixtures";

const RULES: PayrollRules = {
  from_month: "2026-11-01",
  days_off: 2,
  hours_per_day: 8,
  ot_normal: 1.5,
  ot_rest_day: 2,
  ot_holiday: 3,
  days_off_paid: true,
};
const days = (count: number, symbol = "X") =>
  Object.fromEntries(
    Array.from({ length: count }, (_, i) => [i + 1, day(symbol)]),
  );
const pay = (more: Partial<PersonPay>): PersonPay => ({
  from_month: "2026-11-01",
  salary: null,
  days_off: null,
  ...more,
});

/** Lan has a salary, Hoa comes now and then, Tư in the evenings; Bảy works in the garden. */
const PEOPLE = [
  employee(1, "Lan"),
  employee(2, "Hoa"),
  employee(3, "Tư"),
  employee(4, "Bảy", {
    department_id: id(51),
    department: "Vườn",
    book: "garden",
  }),
];
const PAY = {
  [id(1)]: pay({ salary: 9_300_000 }),
  [id(2)]: pay({ daily_wage: 250_000 }),
  [id(3)]: pay({ daily_wage: 150_000, half_day: true }),
  [id(4)]: pay({ salary: 31_000_000 }),
};
const sheet = (more: Partial<AttendanceSheet>) =>
  sheetOf({ people: PEOPLE, payroll: { rules: RULES, pay: PAY }, ...more });
const NOVEMBER = sheet({
  month: "2026-11",
  days: {
    [id(1)]: days(30),
    [id(2)]: days(12),
    [id(3)]: days(28, "X/2"),
    [id(4)]: days(30),
  },
});
const amounts = (due: ReturnType<typeof payDue>) =>
  due?.people.map(({ name, amount }) => [name, amount]);

describe("payDue (FR-D17)", () => {
  it("is what the payroll says once the month is over, of this area only", () => {
    const due = payDue(NOVEMBER, null, "resort")!;
    const [resort] = payrollOf(NOVEMBER).groups;
    expect(due).toMatchObject({ state: "counted", unmarked: 0 });
    expect(due.amount).toBe(resort.sum.total);
    expect(amounts(due)).toEqual([
      ["Lan", 9_300_000],
      ["Hoa", 3_000_000],
      ["Tư", 4_200_000],
    ]);
    expect(payDue({ ...NOVEMBER, closed_at: "x" }, null, "resort")?.state).toBe(
      "closed",
    );
  });

  it("expects a whole month from salaries, and the days of the month before from the others", () => {
    const due = payDue(sheet({}), NOVEMBER, "resort")!;
    expect(due.state).toBe("expected");
    expect(amounts(due)).toEqual([
      ["Lan", 9_300_000],
      ["Hoa", 3_000_000],
      ["Tư", 4_200_000],
    ]);
    expect(due.people.map(({ detail }) => detail[1])).toEqual([
      "dự kiến đủ 31 ngày",
      "dự kiến 12 ngày",
      "dự kiến 28 buổi",
    ]);
  });

  it("follows what has happened already: a day over the allowance, more days than before", () => {
    const due = payDue(
      sheet({
        days: {
          [id(1)]: {
            ...days(18),
            19: day("OFF"),
            20: day("OFF"),
            21: day("OFF"),
          },
          [id(2)]: days(15),
        },
      }),
      NOVEMBER,
      "resort",
    )!;
    expect(amounts(due)?.slice(0, 2)).toEqual([
      ["Lan", 9_000_000],
      ["Hoa", 3_750_000],
    ]);
    expect(due.people[0].detail[1]).toBe("nghỉ quá 1 ngày");
  });

  it("counts a month as over only after its last day", () => {
    const last = payDue(sheet({ today: "2026-12-31" }), null, "resort");
    const next = payDue(
      sheet({ today: "2027-01-01", days: { [id(1)]: days(28) } }),
      null,
      "resort",
    );
    expect(last?.state).toBe("expected");
    expect(next?.state).toBe("counted");
  });

  it("takes days that nobody marked as worked, for a salary only", () => {
    const due = payDue(
      sheet({
        today: "2027-01-02",
        days: { [id(1)]: days(20), [id(2)]: days(5) },
      }),
      NOVEMBER,
      "resort",
    )!;
    expect(due).toMatchObject({ state: "counted", unmarked: 11 });
    expect(amounts(due)).toEqual([
      ["Lan", 9_300_000],
      ["Hoa", 1_250_000],
      ["Tư", 0],
    ]);
    expect(due.people[0].detail).toContain("11 ngày chưa chấm");
    // The same month, closed: what the payroll says and nothing else.
    const closed = payDue(
      sheet({
        today: "2027-01-02",
        closed_at: "2027-01-01T00:00:00Z",
        days: { [id(1)]: days(20) },
      }),
      null,
      "resort",
    )!;
    expect(closed).toMatchObject({ amount: 6_000_000, unmarked: 0 });
  });

  it("names who has no salary yet, and adds nothing for them", () => {
    const due = payDue(
      sheet({ payroll: { rules: RULES, pay: { [id(1)]: PAY[id(1)] } } }),
      null,
      "resort",
    )!;
    expect(due.amount).toBe(9_300_000);
    expect(amounts(due)?.[1]).toEqual(["Hoa", null]);
  });

  it("says nothing without rules, salaries, people or marks", () => {
    expect(payDue(sheetOf(), null, "resort")).toBeNull();
    expect(
      payDue(sheet({ payroll: { rules: RULES, pay: {} } }), null, "resort"),
    ).toBeNull();
    expect(payDue(NOVEMBER, null, "poultry")).toBeNull();
    expect(payDue({ ...NOVEMBER, days: {} }, null, "resort")).toBeNull();
  });
});
