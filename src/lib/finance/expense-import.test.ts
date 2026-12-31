import { describe, expect, it } from "vitest";

import {
  areaOf,
  departmentCode,
  departmentName,
  describeExpense,
  itemOf,
  planExpenses,
  readDay,
  readExpenseBook,
  type ExpenseBook,
  type RecordedExpense,
} from "@/lib/finance/expense-import";
import { itemAmount, itemsTotal } from "@/lib/finance/items";

const TODAY = "2026-12-29";
const HEAD = ["Ngày", "Nội dung", "Số tiền ghi"];
const read = (data: unknown[][], sheet = "Vườn") =>
  readExpenseBook([{ sheet, data }], TODAY);
const book = (data: unknown[][], sheet?: string) => {
  const result = read(data, sheet);
  if ("error" in result) throw new Error(result.error);
  return result;
};
const garden = (...rows: unknown[][]): ExpenseBook => book([HEAD, ...rows]);
const plan = (
  { sheets, thousands }: ExpenseBook,
  recorded: RecordedExpense[] = [],
  departmentId: string | null = "garden",
) =>
  planExpenses(sheets[0], {
    factor: thousands ? 1000 : 1,
    departmentId,
    recorded,
  });

describe("readDay", () => {
  it("reads the ways a day is written", () => {
    expect(readDay("02/12/2026", TODAY)).toBe("2026-12-02");
    expect(readDay("2-12-26", TODAY)).toBe("2026-12-02");
    expect(readDay("11/12 (?)", TODAY)).toBe("2026-12-11");
    expect(readDay(new Date("2026-12-10T00:00:00Z"), TODAY)).toBe("2026-12-10");
  });

  it("takes the closest year when none is written", () => {
    expect(readDay("28/12", "2027-01-04")).toBe("2026-12-28");
    expect(readDay("31/12", TODAY)).toBe("2026-12-31");
    expect(readDay("02/01", TODAY)).toBe("2027-01-02");
  });

  it("refuses what is no day", () => {
    for (const wrong of ["31/02", "00/12", "12", "hôm qua", "", null, 46000]) {
      expect(readDay(wrong, TODAY)).toBeNull();
    }
  });
});

describe("readExpenseBook", () => {
  it("finds the table under a heading, whatever the titles are called", () => {
    const { sheets, thousands } = book([
      ["SỔ CHI – THÁNG 12/2026", null, null, null],
      [null, null, null, null],
      ["Ngày", "Tên hàng, việc đã làm", "Thành tiền", "Ghi chú"],
      ["08/12/2026", "3 kg vôi", 120, null],
      ["09/12/2026", "Thuốc", 90, "mua chịu"],
      [null, "TỔNG CỘNG (cả tháng)", 210, null],
    ]);
    expect(thousands).toBe(true);
    expect(sheets).toEqual([
      {
        sheet: "Vườn",
        problems: [],
        written: 210,
        lines: [
          {
            row: 4,
            date: "2026-12-08",
            unsure: false,
            text: "3 kg vôi",
            amount: 120,
          },
          {
            row: 5,
            date: "2026-12-09",
            unsure: false,
            text: "Thuốc (mua chịu)",
            amount: 90,
          },
        ],
      },
    ]);
  });

  it("keeps a row without a day with the day above it", () => {
    const { sheets } = garden(
      ["11/12 (?)", "Xăng", 100],
      [null, "Nhớt", 50],
      ["12/12", "Cám", 350],
    );
    expect(sheets[0].lines.map(({ date, unsure }) => [date, unsure])).toEqual([
      ["2026-12-11", true],
      ["2026-12-11", true],
      ["2026-12-12", false],
    ]);
  });

  it("says why a row is left out, and never drops one in silence", () => {
    const { sheets } = garden(
      [null, "Không ngày", 10],
      ["32/12", "Ngày sai", 10],
      ["02/12", "Không tiền", null],
      ["02/12", null, 10],
      ["02/12", "Chữ", "khoảng 100"],
      ["02/12", "Âm", -5],
      ["02/12", "Đúng", 10],
      ["02/12", null, null],
    );
    expect(sheets[0].lines).toHaveLength(1);
    expect(
      sheets[0].problems.map(({ row, problem }) => [row, problem]),
    ).toEqual([
      [2, "Thiếu ngày."],
      [3, "Không đọc được ngày “32/12”."],
      [4, "Thiếu số tiền."],
      [5, "Thiếu nội dung."],
      [6, "Số tiền không phải là số."],
      [7, "Số tiền phải lớn hơn 0."],
    ]);
  });

  it("reads full amounts typed as text, and does not take them for thousands", () => {
    const { sheets, thousands } = garden(
      ["02/12", "Xăng", "100.000 đ"],
      ["02/12", "Cám", "1,350,000"],
    );
    expect(thousands).toBe(false);
    expect(sheets[0].lines.map(({ amount }) => amount)).toEqual([
      100_000, 1_350_000,
    ]);
  });

  it("does not take a purchase for the total", () => {
    const { sheets } = garden(
      ["02/12", "Tổng vệ sinh chuồng", 200],
      ["Tổng cộng", null, 200],
    );
    expect(sheets[0].lines).toHaveLength(1);
    expect(sheets[0].written).toBe(200);
  });

  it("leaves out sheets without a table and says when there is none", () => {
    const two = readExpenseBook(
      [
        { sheet: "Ghi chú", data: [["Nhớ hỏi giá"]] },
        { sheet: "gà", data: [HEAD, ["02/12", "Cám", 350]] },
      ],
      TODAY,
    );
    expect("sheets" in two && two.sheets.map(({ sheet }) => sheet)).toEqual([
      "gà",
    ]);
    expect(read([["Tên", "Lương"]])).toHaveProperty("error");
    expect(read([HEAD])).toEqual({ error: "File chưa có khoản chi nào." });
    expect(
      read([HEAD, ...Array.from({ length: 1001 }, () => ["02/12", "x", 1])]),
    ).toHaveProperty("error", expect.stringContaining("1001 dòng"));
  });
});

describe("itemOf", () => {
  const item = (text: string, amount: number) => itemOf({ text, amount }, 1000);

  it("takes quantity and unit when they stand in front", () => {
    expect(item("3 bao phân bò", 600)).toEqual({
      name: "Phân bò",
      quantity: 3,
      unit: "bao",
      unit_price: 200_000,
    });
    expect(item("12m lưới", 360)).toMatchObject({
      name: "Lưới",
      quantity: 12,
      unit: "m",
    });
    expect(item("1,5 kg vôi", 180)).toMatchObject({
      quantity: 1.5,
      unit_price: 120_000,
    });
  });

  it("reads quantity × price only when it makes the amount", () => {
    expect(item("Rổ nhựa: 5 x 30", 150)).toEqual({
      name: "Rổ nhựa",
      quantity: 5,
      unit: "",
      unit_price: 30_000,
    });
    expect(item("Lưới 4 x 25", 300)).toEqual({
      name: "Lưới 4 x 25",
      quantity: 1,
      unit: "",
      unit_price: 300_000,
    });
  });

  it("leaves everything else as it was written", () => {
    for (const text of [
      "2 cái ốc + 3 cái vít",
      "5 dầu nhớt",
      "1 cần câu", // "cần" is no "can"
      "Sửa 3 cái chuồng",
      "Xăng máy cắt cỏ",
    ]) {
      expect(item(text, 250)).toEqual({
        name: text,
        quantity: 1,
        unit: "",
        unit_price: 250_000,
      });
    }
  });

  it("always comes to the amount that was written", () => {
    for (const [text, amount] of [
      ["3 cái máng", 80],
      ["7 bịch mỡ", 100],
      ["6 cây chổi", 190],
    ] as const) {
      expect(itemAmount(item(text, amount))).toBe(amount * 1000);
    }
  });
});

describe("planExpenses", () => {
  const recorded = (
    items: Array<[string, number, string, number]>,
    more: Partial<RecordedExpense> = {},
  ): RecordedExpense => ({
    expense_date: "2026-12-02",
    department_id: "garden",
    department: "Vườn",
    description: "Chi phí vườn",
    amount: 0,
    items: items.map(([name, quantity, unit, unit_price]) => ({
      name,
      quantity,
      unit,
      unit_price,
    })),
    ...more,
  });

  it("makes one expense of a day, in the order of the days", () => {
    const days = plan(
      garden(
        ["03/12", "Dầu", 57],
        ["02/12", "Xăng", 100],
        ["02/12", "10 gói thuốc", 80],
        ["03/12 (?)", "Xăng", 100],
      ),
    );
    expect(
      days.map(({ date, amount, items, unsure }) => [
        date,
        amount,
        items.length,
        unsure,
      ]),
    ).toEqual([
      ["2026-12-02", 180_000, 2, false],
      ["2026-12-03", 157_000, 2, true],
    ]);
    expect(days.every((day) => itemsTotal(day.items) === day.amount)).toBe(
      true,
    );
  });

  it("leaves out what the department has already, and adds only what is new", () => {
    const file = garden(
      ["02/12", "Xăng máy cắt cỏ", 100],
      ["02/12", "Xăng máy cắt cỏ", 100],
      ["02/12", "10 gói thuốc", 80],
      ["03/12", "Dầu", 57],
    );
    const [second, third] = plan(file, [
      recorded([
        ["xăng máy cắt cỏ", 1, "", 100_000],
        ["Thuốc", 10, "gói", 8_000],
      ]),
    ]);
    expect(second.known.map(({ name }) => name)).toEqual([
      "Xăng máy cắt cỏ",
      "Thuốc",
    ]);
    expect(second.items.map(({ name }) => name)).toEqual(["Xăng máy cắt cỏ"]);
    expect(second.amount).toBe(100_000);
    expect(third.known).toEqual([]);

    const again = plan(file, [
      recorded([
        ["Xăng máy cắt cỏ", 1, "", 100_000],
        ["Xăng máy cắt cỏ", 1, "", 100_000],
        ["Thuốc", 10, "gói", 8_000],
      ]),
      recorded([["Dầu", 1, "", 57_000]], { expense_date: "2026-12-03" }),
    ]);
    expect(again.every(({ items }) => items.length === 0)).toBe(true);
  });

  it("points at the same amount elsewhere on that day, but keeps the line", () => {
    const kitchen = { department_id: "kitchen", department: "Nhà hàng" };
    const file = garden(
      ["02/12", "Xăng máy cắt cỏ", 100],
      ["02/12", "Cám", 100],
    );
    const [found] = plan(file, [
      recorded([["đổ xăng xe đi chợ", 1, "", 100_000]], kitchen),
    ]);
    expect(found.items).toHaveLength(2);
    expect(found.similar).toEqual({ 0: "“đổ xăng xe đi chợ” của Nhà hàng" });
    // One that was recorded as a total is known by its description.
    expect(
      plan(file, [
        recorded([], { ...kitchen, description: "Xăng", amount: 100_000 }),
      ])[0].similar,
    ).toEqual({ 0: "“Xăng” của Nhà hàng" });
    // Another amount, or another day, is another purchase.
    expect(
      plan(file, [
        recorded([["Xăng", 1, "", 90_000]], kitchen),
        recorded([["Xăng", 1, "", 100_000]], {
          ...kitchen,
          expense_date: "2026-12-03",
        }),
      ])[0].similar,
    ).toEqual({});
  });

  it("splits a day with more lines than an expense can hold", () => {
    const days = plan(
      garden(
        ...Array.from({ length: 150 }, (_, i) => ["02/12", `Món ${i}`, 10]),
      ),
    );
    expect(days.map(({ items }) => items.length)).toEqual([100, 50]);
    expect(new Set(days.map(({ key }) => key)).size).toBe(2);
  });
});

describe("names", () => {
  it("takes the department from the sheet, unless it says nothing", () => {
    expect(departmentName(" ao  tôm ")).toBe("Ao tôm");
    expect(departmentName("Sheet1")).toBe("");
    // Costs of keeping chickens, not a dish.
    expect(departmentName("Gà ")).toBe("Nuôi gà");
    expect(departmentName("vịt")).toBe("Nuôi vịt");
    expect(departmentName("Chuồng gà")).toBe("Chuồng gà");
    expect(departmentName("Trang tính 2")).toBe("");
  });

  it("knows the area of a department by its words, not by letters inside one", () => {
    expect(
      ["Vườn", "Ruộng lúa", "ao tôm", "Nuôi cá", "gà", "Nuôi vịt"].map(areaOf),
    ).toEqual(["garden", "garden", "fish", "fish", "poultry", "poultry"]);
    for (const name of ["Nhà hàng", "Báo cáo", "Kế toán", ""]) {
      expect(areaOf(name)).toBe("resort");
    }
  });

  it("gives a department a code that is free", () => {
    expect(departmentCode("Nuôi gà", ["FO", "HK"])).toBe("NUOIGA");
    expect(departmentCode("Vườn", ["VUON", "VUON2"])).toBe("VUON3");
    expect(departmentCode("???", [])).toBe("BP");
  });

  it("says what the expense is, and that its day is not sure", () => {
    expect(describeExpense("Ao tôm", false)).toBe("Chi phí ao tôm");
    expect(describeExpense("Vườn", true)).toBe(
      "Chi phí vườn (ngày trong sổ chưa chắc)",
    );
  });
});
