import { describe, expect, it } from "vitest";

import { monthsToShow, payGlance } from "@/lib/attendance/pay-glance";
import { payrollOf } from "@/lib/attendance/payroll";
import type { AttendanceSheet, PayrollRules } from "@/lib/attendance/types";
import { day, employee, id, sheetOf } from "@/test/attendance-fixtures";

const RULES: PayrollRules = {
  from_month: "2026-12-01",
  days_off: 2,
  hours_per_day: 8,
  ot_normal: 1.5,
  ot_rest_day: 2,
  ot_holiday: 3,
  days_off_paid: true,
};
/** The first `count` days with one symbol. */
const days = (count: number, symbol = "X") =>
  Object.fromEntries(
    Array.from({ length: count }, (_, i) => [i + 1, day(symbol)]),
  );
/** Without the narrow spaces that Intl puts into an amount. */
const plain = (text: string) => text.replace(/\s/g, " ");
const glance = (more: Partial<AttendanceSheet>) => {
  const pay = payGlance(sheetOf(more));
  const people = pay.departments.flatMap((department) => department.people);
  return {
    ...pay,
    detail: pay.detail.join(" · "),
    person: (name: string) => {
      const found = people.find((person) => person.name === name)!;
      return { ...found, detail: plain(found.detail.join(" · ")) };
    },
    fact: (label: string) => {
      const found = pay.facts.find((fact) => fact.label === label);
      return found && plain(`${found.value}; ${found.note}`);
    },
  };
};

const GARDEN = {
  department_id: id(51),
  department: "Vườn",
  book: "garden",
} as const;
const PEOPLE = [
  employee(1, "Lan"),
  employee(2, "Minh"),
  employee(3, "Hoa", GARDEN),
  employee(4, "Tư", GARDEN),
];
/** Lan: 18 days and 3 off; Minh: everything; Hoa by the day; Tư in the evenings. */
const DECEMBER: Partial<AttendanceSheet> = {
  people: PEOPLE,
  days: {
    [id(1)]: { ...days(18), 19: day("OFF"), 20: day("OFF"), 21: day("OFF") },
    [id(2)]: {
      ...days(21),
      3: day("X", 0, { overtime_minutes: 120, overtime_kind: "normal" }),
    },
    [id(3)]: { ...days(10), 11: day("X/2") },
    [id(4)]: { ...days(20, "X/2"), 21: day("OFF") },
  },
  payroll: {
    rules: RULES,
    pay: {
      [id(1)]: { from_month: "2026-12-01", salary: 9_300_000, days_off: null },
      [id(2)]: { from_month: "2026-12-01", salary: 6_200_000, days_off: null },
      [id(3)]: {
        from_month: "2026-12-01",
        salary: null,
        daily_wage: 240_000,
        days_off: null,
      },
      [id(4)]: {
        from_month: "2026-12-01",
        salary: null,
        daily_wage: 140_000,
        half_day: true,
        days_off: null,
      },
    },
  },
};

describe("payGlance", () => {
  it("has the same amounts as the payroll screen", () => {
    const pay = glance(DECEMBER);
    const payroll = payrollOf(sheetOf(DECEMBER));
    expect(pay.total).toBe(payroll.sum.total);
    expect(pay.departments.map(({ name, total }) => [name, total])).toEqual(
      payroll.groups.map(({ name, sum }) => [name, sum.total]),
    );
    expect(
      pay.departments.flatMap(({ people }) => people.map((p) => p.pay)),
    ).toEqual(
      payroll.groups.flatMap(({ rows }) => rows.map((r) => r.pay?.total)),
    );
    // 20 paid days of 300,000; 21 of 200,000 and two hours; 10.5 × 240,000; 20 sessions.
    expect(pay.person("Lan").pay).toBe(6_000_000);
    expect(pay.person("Minh").pay).toBe(4_275_000);
    expect(pay.person("Hoa").pay).toBe(2_520_000);
    expect(pay.person("Tư").pay).toBe(2_800_000);
    expect(pay.total).toBe(15_595_000);
    expect(pay.departments.reduce((sum, d) => sum + d.share, 0)).toBeCloseTo(1);
  });

  it("says how each person comes to the pay", () => {
    const { person } = glance(DECEMBER);
    expect(person("Lan").detail).toBe(
      "9.300.000 ₫/tháng · 18 công · nghỉ 2 ngày có lương · nghỉ quá 1 ngày",
    );
    expect(person("Minh").detail).toBe(
      "6.200.000 ₫/tháng · 21 công · tăng ca 2 giờ",
    );
    expect(person("Hoa").detail).toBe(
      "240.000 ₫/ngày · 10,5 công · 10 ngày chưa chấm",
    );
    expect(person("Tư").detail).toBe("140.000 ₫/buổi · làm 20 buổi");
  });

  it("knows a daily wage with paid days off, and what a day over it costs (FR-H20)", () => {
    const { person, fact } = glance({
      ...DECEMBER,
      payroll: {
        rules: RULES,
        pay: {
          ...DECEMBER.payroll!.pay,
          [id(1)]: {
            from_month: "2026-12-01",
            salary: null,
            daily_wage: 240_000,
            days_off: 2,
          },
        },
      },
    });
    expect(person("Lan").pay).toBe(20 * 240_000);
    expect(person("Lan").detail).toBe(
      "240.000 ₫/ngày · 18 công · nghỉ 2 ngày có lương · nghỉ quá 1 ngày",
    );
    expect(fact("Nghỉ quá mức")).toBe("1 ngày; Trừ 240.000 ₫");
  });

  it("adds up the attendance behind the total", () => {
    const { fact, detail, status, name, href } = glance(DECEMBER);
    expect({ name, href }).toEqual({
      name: "tháng 12/2026",
      href: "/attendance/payroll?month=2026-12",
    });
    expect(status.label).toBe("Tạm tính");
    expect(detail).toBe(
      "Đã tính 4/4 người · chấm công đến 21/12 · 1 người còn ngày chưa chấm",
    );
    expect(fact("Ngày công")).toBe("59,5; 4 người");
    expect(fact("Nghỉ có lương")).toBe("2 ngày; Trong số ngày được nghỉ");
    expect(fact("Nghỉ quá mức")).toBe("1 ngày; Trừ 300.000 ₫");
    expect(fact("Tăng ca")).toBe("2 giờ; 75.000 ₫");
  });

  it("counts a day as forgotten only when somebody was marked after it", () => {
    const { person, detail } = glance({
      ...DECEMBER,
      people: PEOPLE.slice(0, 2),
      days: { [id(1)]: days(19), [id(2)]: days(19) },
    });
    expect(person("Lan").detail).not.toContain("chưa chấm");
    expect(detail).toBe("Đã tính 2/2 người · chấm công đến 19/12");
  });

  it("shows a missing salary and missing rules as such, never as 0", () => {
    const some = glance({
      ...DECEMBER,
      payroll: {
        rules: RULES,
        pay: { [id(1)]: DECEMBER.payroll!.pay[id(1)] },
      },
    });
    expect(some.total).toBe(6_000_000);
    expect(some.detail).toContain("Đã tính 1/4 người");
    expect(some.person("Minh")).toMatchObject({ pay: null });
    expect(some.person("Minh").detail).toContain("Chưa có mức lương");
    expect(some.departments.find((d) => d.name === "Vườn")?.total).toBeNull();

    const none = glance({
      ...DECEMBER,
      payroll: { ...DECEMBER.payroll!, rules: null },
    });
    expect(none.total).toBeNull();
    expect(none.detail).toContain("Chưa có quy tắc tính lương");
  });

  it("tells about a closed month with its own rules", () => {
    const { status, detail, fact, person } = glance({
      ...DECEMBER,
      today: "2027-01-04",
      closed_at: "2027-01-02T03:00:00Z",
      closed_by_name: "Quản lý",
      people: PEOPLE.slice(0, 1),
      days: {
        [id(1)]: {
          ...days(27),
          28: day("OFF"),
          29: day("OFF"),
          30: day("OFF"),
          31: day("KP"),
        },
      },
      payroll: {
        rules: { ...RULES, days_off_paid: false },
        pay: DECEMBER.payroll!.pay,
      },
    });
    expect(status).toEqual({ label: "Đã chốt", tone: "good" });
    expect(detail).toBe("Đã tính 1/1 người");
    expect(fact("Ngày nghỉ")).toBe("3 ngày; Không tính lương");
    expect(fact("Nghỉ quá mức")).toBe("1 ngày; Hơn số ngày được nghỉ");
    expect(person("Lan").detail).toBe(
      "9.300.000 ₫/tháng · 27 công · nghỉ 2 ngày · nghỉ quá 1 ngày · 1 ngày không lương",
    );
  });

  it("says that a month is over but not closed, and what it leaves", () => {
    const { status, fact } = glance({
      ...DECEMBER,
      today: "2027-01-02",
      people: PEOPLE.slice(0, 1),
      days: { [id(1)]: days(31) },
    });
    expect(status).toEqual({ label: "Chưa chốt công", tone: "warning" });
    expect(fact("Nghỉ có lương")).toBe("0 ngày; 2 ngày nghỉ bù cho tháng sau");
    expect(fact("Nghỉ quá mức")).toBe("0 ngày; Không ai nghỉ quá");
    expect(fact("Tăng ca")).toBe("0 giờ; Không có tiền tăng ca");
  });
});

describe("monthsToShow", () => {
  const empty = sheetOf({ month: "2027-01", today: "2027-01-01" });
  const marked = sheetOf(DECEMBER);

  it("shows this month beside the one before", () => {
    const before = sheetOf({ ...DECEMBER, month: "2026-11" });
    expect(monthsToShow(marked, before)).toEqual({
      shown: marked,
      earlier: before,
    });
    expect(monthsToShow(marked, null)?.earlier).toBeNull();
  });

  it("compares with no month that nobody was marked in: its pay is not 0", () => {
    const unmarked = sheetOf({ month: "2026-11" });
    expect(monthsToShow(marked, unmarked)?.earlier).toBeNull();
    expect(monthsToShow(marked, unmarked, false)?.earlier).toBeNull();
  });

  it("stays with the month before until a day of the new one is marked", () => {
    expect(monthsToShow(empty, marked)).toEqual({
      shown: marked,
      earlier: null,
    });
  });

  it("has nothing to show without any attendance", () => {
    expect(monthsToShow(empty, sheetOf({ month: "2026-12" }))).toBeNull();
    expect(monthsToShow(empty, null)).toBeNull();
  });
});
