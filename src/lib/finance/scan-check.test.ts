import { describe, expect, it } from "vitest";

import { normalizeScan, provesItself, type RawScan } from "@/lib/finance/scan";
import { compareReadings } from "@/lib/finance/scan-check";
import type { FinanceCatalogs } from "@/lib/finance/types";

const catalogs: FinanceCatalogs = {
  hiddenIncomeCategories: [],
  incomeCategories: [],
  expenseCategories: [{ id: "food", name: "Thực phẩm" }],
  departments: [],
  paymentMethods: [
    { id: "cash", name: "Tiền mặt", kind: "cash", default_account_id: "fund" },
    {
      id: "bank",
      name: "Chuyển khoản",
      kind: "bank",
      default_account_id: "acb",
    },
  ],
  accounts: [],
};

/** Adds up: 2 × 14.000 + 3 × 68.000 = 232.000. */
const BILL = {
  readable: true,
  document_date: "19/12/2026",
  document_number: "HD-1",
  total_amount: 232_000,
  payment_method: "Tiền mặt",
  lines: ["Rau hẹ|2|kg|14000|28000", "Cá lóc|3|kg|68000|204000"],
  warnings: [],
} as unknown as RawScan;
const bill = (change: object = {}) => ({ ...BILL, ...change });
/** One figure and nothing that proves it. */
const NOTE = bill({ total_amount: 500_000, lines: [] });
const UNREADABLE = bill({ readable: false });

const reading = (raw: unknown) => {
  const scan = normalizeScan(raw, "expense", catalogs, "2026-12-26");
  return {
    raw,
    state: scan.data
      ? { ok: true as const, data: scan.data }
      : { message: scan.error },
  };
};
const compare = (first: unknown[], second?: unknown[]) =>
  compareReadings(first.map(reading), second?.map(reading), catalogs);
const notes = (first: unknown, second?: unknown) =>
  compare([first], second ? [second] : undefined)[0].data?.warnings;

describe("provesItself (FR-F28)", () => {
  it("is true when the figures leave no room for a misread one", () => {
    expect(provesItself(BILL)).toBe(true);
    expect(
      provesItself(
        bill({ total_amount: 28_000, lines: ["Hẹ|2|kg|14000|28000"] }),
      ),
    ).toBe(true);
    // An income, with a discount.
    const dish = { kind: "service", description: "Lẩu", quantity: 1 };
    const lines = [
      { ...dish, unit_price: 380_000, amount: 380_000 },
      { ...dish, kind: "discount", unit_price: 38_000, amount: 38_000 },
    ];
    expect(provesItself(bill({ total_amount: 342_000, lines }))).toBe(true);
  });

  it.each([
    ["another total", { total_amount: 223_000 }],
    ["a total changed by hand", { printed_total: 250_000 }],
    ["no lines", { lines: [] }],
    ["a line that does not multiply", { lines: ["Cá|3|kg|60000|232000"] }],
    ["a line without a price", { lines: ["Cá|3|kg||232000"] }],
    // The same figure three times: misread once is misread everywhere.
    ["one piece of one thing", { lines: ["Cá|1|kg|232000|232000"] }],
    ["no total", { total_amount: 0 }],
  ])("is false with %s", (_, change) => {
    expect(provesItself(bill(change))).toBe(false);
  });

  it("is false for anything that is no receipt", () => {
    for (const raw of [null, "x", {}, { lines: [null] }]) {
      expect(provesItself(raw)).toBe(false);
    }
  });
});

describe("compareReadings (FR-F28)", () => {
  it("says nothing when both readings agree", () => {
    expect(notes(BILL, BILL)).toEqual([]);
    expect(notes(NOTE, NOTE)).toEqual([]);
  });

  it("tells both amounts when nothing proves either", () => {
    const [warning] = notes(NOTE, { ...NOTE, total_amount: 800_000 })!;
    expect(warning).toMatch(/số tiền khác nhau: 500\.000.+ và 800\.000/);
  });

  it("takes the reading that proves itself, whichever it is", () => {
    const misread = bill({ total_amount: 282_000 });
    for (const [first, second] of [
      [BILL, misread],
      [misread, BILL],
    ]) {
      const [state] = compare([first], [second]);
      expect(state.data).toMatchObject({ amount: 232_000, warnings: [] });
    }
  });

  it("names the lines that were read differently", () => {
    const first = bill({
      total_amount: 230_000,
      lines: ["Rau hẹ|2|kg|14000|28000", "Cá lóc|3|kg|66000|198000"],
    });
    const second = { ...first, lines: BILL.lines };
    const warning = notes(first, second)!.find((note) =>
      note.includes("số lượng hoặc giá"),
    );
    expect(warning).toContain('"Cá lóc"');
    expect(warning).not.toContain("Rau hẹ");
  });

  it("tells both dates, even when the amounts are certain", () => {
    expect(notes(BILL, bill({ document_date: "10/12/2026" }))).toEqual([
      "Hai lần đọc ra ngày khác nhau: 19/12/2026 và 10/12/2026. Xem lại ảnh.",
    ]);
  });

  it("uses a date that only one of them saw, and says so", () => {
    const undated = bill({ document_date: "" });
    const [state] = compare([undated], [BILL]);
    expect(state.data?.date).toBe("2026-12-19");
    expect(state.data?.warnings[0]).toMatch(/Chỉ một trong hai.+19\/12\/2026/);
    // Nobody saw one: today's date is no reading.
    expect(notes(undated, undated)).toEqual([]);
  });

  it("tells a transfer from cash", () => {
    const [warning] = notes(BILL, bill({ payment_method: "Chuyển khoản" }))!;
    expect(warning).toMatch(/Tiền mặt và Chuyển khoản/);
  });

  it("says when only one reading was had, unless it proves itself", () => {
    expect(notes(NOTE)![0]).toMatch(/Mới đọc được một lần/);
    expect(notes(NOTE, UNREADABLE)![0]).toMatch(/Mới đọc được một lần/);
    expect(notes(BILL)).toEqual([]);
    // What the main model could not read, the other one could.
    const [state] = compare([UNREADABLE], [NOTE]);
    expect(state.data?.amount).toBe(500_000);
    expect(compare([UNREADABLE], [UNREADABLE])[0].message).toBeTruthy();
  });

  it("compares the same receipts of a photo, in any order", () => {
    const other = bill({ document_number: "HD-2", document_date: "3/12/2026" });
    const states = compare([BILL, other], [other, BILL]);
    expect(states.map(({ data }) => data?.document_number)).toEqual([
      "HD-1",
      "HD-2",
    ]);
    expect(states.flatMap(({ data }) => data?.warnings)).toEqual([]);
  });

  it("says when they do not see the same number of receipts", () => {
    const other = bill({ document_number: "HD-2" });
    const states = compare([BILL, UNREADABLE], [BILL, other]);
    // The one that could not be read stays in the list.
    expect(states).toHaveLength(2);
    expect(states[1].message).toBeTruthy();
    expect(states[0].data?.warnings[0]).toMatch(/số hóa đơn.+1 và 2/);
  });
});
