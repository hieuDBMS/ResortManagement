import { beforeEach, describe, expect, it } from "vitest";

import {
  byDepartment,
  cellText,
  codesById,
  monthDays,
  parseCell,
  quickCodes,
  totalsOf,
  usualValue,
  whyNot,
  worksIn,
} from "@/lib/attendance/days";
import {
  applyEdits,
  clearAttendanceDrafts,
  conflictsOf,
  EMPTY_DRAFT,
  keyOf,
  merged,
  openChanges,
  readStoredChanges,
  settle,
  storeChanges,
  toSent,
  undoLast,
  withoutSent,
} from "@/lib/attendance/draft";
import {
  parseEmployee,
  parseNewCode,
  readChanges,
} from "@/lib/attendance/forms";
import type { Employee } from "@/lib/attendance/types";
import { attendanceSheets } from "@/lib/attendance/workbook";
import {
  codeId,
  codes,
  day,
  employee,
  id,
  sheetOf,
} from "@/test/attendance-fixtures";

const lan = employee(1, "Lan");
const days = monthDays("2026-12", [
  { id: id(90), day: "2026-12-24", name: "Lễ" },
]);
const byId = codesById(codes);
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};

describe("symbols", () => {
  const read = (text: string, on = 1, person = lan) =>
    parseCell(text, codes, days[on - 1], person);

  it("reads a symbol with overtime, and writes it the same way", () => {
    const value = read(" x + 1,5 ");
    expect(value).toMatchObject({
      code_id: codeId("X"),
      overtime_minutes: 90,
      overtime_kind: "normal",
    });
    expect(cellText(value as never, byId)).toBe("X+1,5");
    expect(cellText(read("X/2") as never, byId)).toBe("X/2");
    expect(read("")).toBeNull();
  });

  it("proposes the kind of overtime from the day", () => {
    const sunday = employee(1, "Lan", { usual_day_off: 0 });
    expect(read("X+2", 6, sunday)).toMatchObject({ overtime_kind: "rest_day" });
    expect(read("OFF+8")).toMatchObject({ overtime_kind: "rest_day" });
    expect(read("L+8", 24, sunday)).toMatchObject({ overtime_kind: "holiday" });
  });

  it("never guesses", () => {
    // "of" on a Vietnamese keyboard must not become "O", sick leave.
    for (const text of ["ò", "1", "+", "X+", "X+25", "X+2+2", "XX"]) {
      expect(read(text), text).toBeTypeOf("string");
    }
  });
});

describe("a month", () => {
  it("adds up halves, leave and overtime, and counts what is missing", () => {
    const totals = totalsOf(
      employee(1, "Lan", { start_date: "2026-12-10" }),
      {
        10: day("X", 1, { overtime_minutes: 90, overtime_kind: "normal" }),
        11: day("X/P"),
        12: day("X/2"),
        13: day("OFF", 1, { overtime_minutes: 480, overtime_kind: "rest_day" }),
        14: day("O"),
        24: day("L"),
      },
      days,
      byId,
      "2026-12-21",
    );
    expect(totals).toMatchObject({
      work: 2,
      leave: 0.5,
      holiday: 1,
      paid: 3.5,
      sick: 1,
      rest: 1,
      absent: 0,
      overtime: { normal: 90, rest_day: 480, holiday: 0 },
      missing: 7, // the 15th to the 21st; not before the 10th, not after today
    });
  });

  it("fills the usual day off, holidays and work, but no day to come", () => {
    const minh = employee(2, "Minh", { usual_day_off: 1 });
    const usual = (on: number, today = "2026-12-31") => {
      const value = usualValue(days[on - 1], minh, codes, today);
      return cellText(value, byId);
    };
    expect([usual(1), usual(7), usual(24)]).toEqual(["X", "OFF", "L"]);
    expect(usual(22, "2026-12-21")).toBe("");
    // Paid by the day (FR-H18): a day without a mark is a day not worked.
    const pay = { salary: null, days_off: null, from_month: "2026-12-01" };
    const usualFor = (on: number, more: object) =>
      cellText(
        usualValue(days[on - 1], minh, codes, "2026-12-31", {
          ...pay,
          ...more,
        }),
        byId,
      );
    const three = (more: object) => [1, 7, 24].map((on) => usualFor(on, more));
    expect(three({ daily_wage: 1 })).toEqual(["OFF", "OFF", "OFF"]);
    // With paid days off (FR-H20) the days are marked like those of a salary.
    expect(three({ daily_wage: 1, days_off: 2 })).toEqual(["X", "OFF", "L"]);
    // Paid by the session (FR-H19): the same, and half a day where days off are paid.
    const session = { daily_wage: 1, half_day: true };
    expect(three(session)).toEqual(["OFF", "OFF", "OFF"]);
    expect(three({ ...session, days_off: 2 })).toEqual(["X/2", "OFF", "L"]);
    expect(three({ salary: 1 })).toEqual(["X", "OFF", "L"]);
    expect(quickCodes(codes, days[23]).map((c) => c.code)[0]).toBe("L");
  });

  it("knows who works in it and what cannot be marked", () => {
    expect(
      worksIn({ start_date: "2026-12-31", end_date: null }, "2026-12"),
    ).toBe(true);
    expect(
      worksIn({ start_date: "2026-01-01", end_date: "2026-11-30" }, "2026-12"),
    ).toBe(false);
    const why = (symbol: string, date: string) =>
      whyNot(lan, date, day(symbol), byId, "2026-12-21");
    expect(why("X", "2026-12-21")).toBeNull();
    expect(why("P", "2026-12-22")).toBeNull();
    expect(why("X", "2026-12-22")).toMatch(/chưa tới/);
    expect(why("X", "2025-12-31")).toMatch(/không làm việc/);
  });
});

describe("unsaved marks", () => {
  const sheet = sheetOf({ days: { [id(1)]: { 1: day("X", 7) } } });
  const edit = (on: number, symbol: string | null) => ({
    person: id(1),
    day: on,
    value: symbol ? { ...day(symbol), version: undefined } : null,
  });
  beforeEach(() => sessionStorage.clear());

  it("lie over the saved days, and undo step by step", () => {
    let draft = applyEdits(EMPTY_DRAFT, sheet, [edit(1, "P"), edit(2, "X")]);
    draft = applyEdits(draft, sheet, [edit(2, "KP")]);
    expect(merged(sheet, draft.changes)[id(1)][2].code_id).toBe(codeId("KP"));
    draft = undoLast(draft);
    expect(merged(sheet, draft.changes)[id(1)][2].code_id).toBe(codeId("X"));
    expect(undoLast(draft).changes).toEqual({});
    expect(sheet.days[id(1)][1].code_id).toBe(codeId("X"));
  });

  it("are gone when a day is as it was saved", () => {
    const draft = applyEdits(EMPTY_DRAFT, sheet, [edit(1, "P")]);
    expect(applyEdits(draft, sheet, [edit(1, "X")]).changes).toEqual({});
  });

  it("notice a change of somebody else, and settle it", () => {
    const draft = applyEdits(EMPTY_DRAFT, sheet, [edit(1, "P")]);
    const now = sheetOf({ days: { [id(1)]: { 1: day("KP", 9) } } });
    const open = openChanges(draft.changes, now);
    const keys = conflictsOf(open, now);
    expect(keys).toEqual([keyOf(id(1), 1)]);
    const mine = settle(draft, now, keys, "mine").changes;
    expect(conflictsOf(mine, now)).toEqual([]);
    expect(toSent("2026-12", mine)[0]).toMatchObject({
      work_date: "2026-12-01",
      version: 9,
    });
    expect(settle(draft, now, keys, "theirs").changes).toEqual({});
    // Somebody saved the same mark: nothing is left to save.
    const same = sheetOf({ days: { [id(1)]: { 1: day("P", 9) } } });
    expect(openChanges(draft.changes, same)).toEqual({});
  });

  it("keep what was marked while saving", () => {
    const sent = applyEdits(EMPTY_DRAFT, sheet, [edit(1, "P"), edit(2, "X")]);
    const later = applyEdits(sent, sheet, [edit(2, "KP")]);
    expect(Object.keys(withoutSent(later, sent.changes).changes)).toEqual([
      keyOf(id(1), 2),
    ]);
  });

  it("survive a reload, not a sign-out", () => {
    const { changes } = applyEdits(EMPTY_DRAFT, sheet, [edit(1, null)]);
    storeChanges("2026-12", changes);
    expect(readStoredChanges("2026-12")).toEqual(changes);
    expect(readStoredChanges("2026-11")).toEqual({});
    clearAttendanceDrafts();
    expect(readStoredChanges("2026-12")).toEqual({});
  });
});

describe("what the server accepts", () => {
  const change = {
    employee_id: id(1),
    work_date: "2026-12-01",
    version: 0,
    code_id: codeId("X"),
    overtime_minutes: 60,
    overtime_kind: "normal",
  };

  it("takes valid changes only", () => {
    expect(readChanges("2026-12", [change])).toHaveLength(1);
    for (const bad of [
      { work_date: "2026-11-30" },
      { work_date: "2026-12-32" },
      { employee_id: "x" },
      { overtime_kind: null },
      { overtime_minutes: 2000 },
      { time_in: "25:00" },
      { version: "0" },
    ]) {
      expect(
        readChanges("2026-12", [{ ...change, ...bad }]),
        JSON.stringify(bad),
      ).toBeNull();
    }
    expect(readChanges("2026-12", [change, change])).toBeNull();
    expect(readChanges("2026-12", [])).toBeNull();
  });

  it("checks an employee and a symbol", () => {
    const person = {
      full_name: " Nguyễn  Lan ",
      department_id: id(50),
      start_date: "2026-12-01",
      usual_day_off: "0",
    };
    expect(parseEmployee(form(person)).data).toMatchObject({
      full_name: "Nguyễn Lan",
      usual_day_off: 0,
      end_date: null,
    });
    expect(
      parseEmployee(form({ ...person, end_date: "2026-11-30" })).errors,
    ).toHaveProperty("end_date");
    const symbol = { code: "ts", name: "Thai sản", category: "sick" };
    expect(
      parseNewCode(form({ ...symbol, work_days: "0", paid_days: "0" })).data,
    ).toMatchObject({ code: "TS" });
    expect(
      parseNewCode(form({ ...symbol, code: "T+S", work_days: "1" })).errors,
    ).toMatchObject({
      code: expect.any(String),
      work_days: expect.any(String),
    });
  });
});

it("puts the month, its totals and its notes in the Excel file", () => {
  const [table, summary, details] = attendanceSheets(
    sheetOf({
      days: {
        [id(1)]: {
          1: day("X", 1, { overtime_minutes: 90, overtime_kind: "normal" }),
          2: day("KP", 2, { note: "=không báo" }),
        },
      },
    }),
  );
  const values = (rows: unknown[]) =>
    (rows as Array<Array<{ value?: unknown } | null>>).map((row) =>
      row.map((cell) => cell?.value),
    );
  const row = values(table.data).find((cells) => cells[2] === "Lan")!;
  expect(row.slice(3, 6)).toEqual(["X+1,5", "KP", ""]);
  expect(row.slice(-5)).toEqual([1, 0, 0, 1, 1.5]);
  // "0.##" would show a whole number as "1.".
  const formats = (
    table.data as Array<Array<{ value?: unknown; format?: string } | null>>
  )
    .find((cells) => cells[2]?.value === "Lan")!
    .slice(-5)
    .map((cell) => cell?.format);
  expect(formats).toEqual(["0", "0", "0", "0", "0.0#"]);
  // Every row spans the same columns, or Excel shifts the cells.
  const width = table.columns.length;
  for (const cells of table.data) {
    if (cells.length > 1) expect(cells.length).toBeLessThanOrEqual(width);
  }
  expect(values(summary.data)[2]).toContain("KP: Vắng không phép");
  expect(values(details.data).slice(1)).toHaveLength(2);
});

it("puts the restaurant and the rooms in one group, the resort, first (FR-H21)", () => {
  const farm = (n: number, department: string, book: Employee["book"]) =>
    employee(n, department, { department_id: id(n), department, book });
  const groups = byDepartment([
    farm(60, "Vườn", "garden"),
    farm(61, "Ao tôm", "fish"),
    employee(1, "Lan"),
    employee(2, "Phúc", { department_id: id(51), department: "Nhà hàng" }),
  ]);
  expect(
    groups.map(({ name, book, people }) => [
      name,
      book,
      people.map((person) => person.full_name),
    ]),
  ).toEqual([
    ["Resort", "resort", ["Lan", "Phúc"]],
    ["Ao tôm", "fish", ["Ao tôm"]],
    ["Vườn", "garden", ["Vườn"]],
  ]);
});
