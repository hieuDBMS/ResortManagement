// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import type { PayDue } from "@/lib/attendance/pay-due";
import type { FinanceBook } from "@/lib/finance/books";
import { parseRange } from "@/lib/finance/range";
import { inRange } from "@/lib/finance/report";
import {
  gapText,
  leftOf,
  reachedOf,
  revenueTarget,
  targetMonths,
  verdictOf,
} from "@/lib/finance/target";
import type { FinanceEntry } from "@/lib/finance/types";

const { getEntries } = vi.hoisted(() => ({ getEntries: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/finance/data", () => ({ getEntries }));

const entry = (
  entry_date: string,
  amount: number,
  category = "Nhà hàng",
): FinanceEntry => ({
  id: `${entry_date}-${category}-${amount}`,
  kind: amount > 0 ? "income" : "expense",
  number: "P",
  entry_date,
  amount: Math.abs(amount),
  category,
  department: null,
  payment_method: "Tiền mặt",
  account_id: "a",
  account: "Két",
  description: "",
});
const ALL = [
  entry("2026-12-05", 20_000_000),
  entry("2026-12-20", 45_000_000),
  entry("2026-12-22", 10_000_000),
  entry("2026-12-22", -30_000_000, "Thực phẩm"),
  entry("2027-01-01", 7_000_000),
];
const due = (
  month: string,
  amount: number,
  state: PayDue["state"] = "counted",
  more: Partial<PayDue> = {},
): PayDue => ({
  month,
  amount,
  state,
  people: [{ id: "1", name: "Lan", amount, detail: [] }],
  unmarked: 0,
  ...more,
});
const PAY = [
  due("2026-12", 62_000_000),
  due("2027-01", 31_000_000, "expected"),
];

async function read(
  params: Record<string, string>,
  today: string,
  entries = ALL,
  book: FinanceBook = "resort",
) {
  const { loadFinanceReport } = await import("@/lib/finance/report-data");
  getEntries.mockImplementation(
    async (_: string, from: string, to: string) => ({
      data: inRange(entries, from, to),
      error: null,
    }),
  );
  const range = parseRange(params, today);
  const report = (await loadFinanceReport(book, range, null, today)).data!;
  const months = targetMonths(range, today, report);
  return {
    months,
    of: (pay: PayDue[]) => revenueTarget({ range, today, report, pay }),
    target: revenueTarget({
      range,
      today,
      report,
      pay: PAY.filter(({ month }) => months.includes(month)),
    }),
  };
}
const plain = (notes?: string[]) => notes?.join(" ").replace(/\u00a0/g, " ");

describe("revenueTarget (FR-D17)", () => {
  it("sets what is left of a month after its expenses against the pay", async () => {
    const { target } = await read({ month: "2026-12" }, "2027-01-02");
    const row = target!.whole;
    expect(target).toMatchObject({
      whole: {
        name: "Tháng 12/2026",
        income: 75_000_000,
        spent: 30_000_000,
        pay: 62_000_000,
        payOf: "Lương cả tháng của 1 người",
      },
      // It is over: nothing is to come.
      passed: null,
      ahead: null,
      part: null,
    });
    // 45.000.000 is left: 17.000.000 too little, although more came in than the pay.
    expect(leftOf(row)).toBe(45_000_000);
    expect(plain([gapText(row)])).toBe("Thiếu 17.000.000 ₫");
    expect(reachedOf(row)).toBeCloseTo(45 / 62, 6);
    expect(target?.days).toHaveLength(31);
    expect(target?.days[21]).toEqual({
      date: "2026-12-22",
      income: 10_000_000,
      spent: 30_000_000,
      left: 45_000_000,
    });
    // Enough on the 20th, and not any more on the 22nd: it is not said.
    expect(target?.since).toBeNull();
    expect(plain([verdictOf(target!)])).toBe(
      "Tháng 12/2026 thiếu 17.000.000 ₫ để trả lương.",
    );
    expect(target?.notes).toEqual([
      "Lương tháng 12/2026 tính từ chấm công, chưa chốt.",
    ]);
  });

  it("names the day from which it stays enough", async () => {
    const { target } = await read({ month: "2026-12" }, "2027-01-02", [
      ...ALL,
      entry("2026-12-28", 20_000_000),
    ]);
    expect(target?.since).toBe("2026-12-28");
    expect(plain([gapText(target!.whole), verdictOf(target!)])).toBe(
      "Dư 3.000.000 ₫ Tháng 12/2026 đã đủ trả lương, dư 3.000.000 ₫.",
    );
  });

  it("calls more spent than taken in a loss: nothing reached, never a minus", async () => {
    const { target } = await read({ date: "2026-12-22" }, "2027-01-02");
    const row = target!.part!;
    expect(row).toMatchObject({ income: 10_000_000, spent: 30_000_000 });
    expect(reachedOf(row)).toBe(0);
    expect(leftOf(row)).toBe(-20_000_000);
    expect(plain([gapText(row)])).toBe("Thiếu 22.000.000 ₫");
  });

  it("does not count pay twice that is written down as an expense", async () => {
    const { target } = await read({ month: "2026-12" }, "2027-01-02", [
      ...ALL,
      entry("2026-12-31", -60_000_000, "Lương & bảo hiểm"),
    ]);
    expect(target?.whole.spent).toBe(30_000_000);
    expect(target?.days.at(-1)).toMatchObject({ spent: 0, left: 45_000_000 });
    expect(plain(target?.notes)).toContain("để không trừ lương hai lần");
    const day = await read({ date: "2026-12-31" }, "2027-01-02", [
      ...ALL,
      entry("2026-12-31", -60_000_000, "Lương & bảo hiểm"),
    ]);
    expect(day.target).toMatchObject({
      part: { spent: 0 },
      whole: { spent: 30_000_000 },
    });
  });

  it("says what every day to come has to leave, while the month runs", async () => {
    const { target } = await read({ month: "2027-01" }, "2027-01-02", [
      ...ALL,
      entry("2027-01-02", -5_000_000, "Thực phẩm"),
    ]);
    expect(target?.whole).toMatchObject({
      income: 7_000_000,
      spent: 5_000_000,
      pay: 31_000_000,
    });
    expect(target?.passed).toBe("đã qua 2 trên 31 ngày");
    // 29.000.000 over the 29 days left.
    expect(target?.ahead).toEqual({ days: 29, each: 1_000_000 });
    expect(plain([verdictOf(target!)])).toBe(
      "Tháng 1/2027 còn thiếu 29.000.000 ₫ nữa mới đủ trả lương.",
    );
    expect(plain(target?.notes)).toContain("là dự kiến, theo chấm công");
    const last = await read({ month: "2027-01" }, "2027-01-31");
    expect(last.target).toMatchObject({ passed: null, ahead: null });
  });

  it("says the same of yesterday, which is read in the morning, but not of a month gone by", async () => {
    const yesterday = await read({ date: "2027-01-01" }, "2027-01-02");
    // 24.000.000 over the 30 days after it.
    expect(yesterday.target).toMatchObject({
      passed: "đã qua 1 trên 31 ngày",
      ahead: { days: 30, each: 800_000 },
      part: { name: "Ngày 01/01", pay: 1_000_000, payOf: "Lương một ngày" },
    });
    const long = await read({ date: "2026-12-10" }, "2027-01-02");
    expect(long.target).toMatchObject({
      passed: "đã qua 10 trên 31 ngày",
      ahead: null,
    });
  });

  it("gives a day its part of the month, and the month up to that day", async () => {
    const { target } = await read({ date: "2026-12-20" }, "2027-01-02");
    expect(target).toMatchObject({
      part: {
        name: "Ngày 20/12",
        income: 45_000_000,
        spent: 0,
        pay: 2_000_000,
      },
      whole: {
        name: "Tháng 12/2026",
        income: 65_000_000,
        spent: 0,
        pay: 62_000_000,
      },
      passed: "đã qua 20 trên 31 ngày",
      months: [],
      days: [],
    });
    const end = await read({ date: "2026-12-31" }, "2027-01-02");
    expect(end.target).toMatchObject({
      whole: { income: 75_000_000, spent: 30_000_000, pay: 62_000_000 },
      passed: null,
    });
  });

  it("splits a week over two months, and needs the pay of both", async () => {
    const week = await read({ week: "2026-12-28" }, "2027-01-02");
    expect(week.months).toEqual(["2026-12", "2027-01"]);
    // Four days of 2.000.000 and three of 1.000.000.
    expect(week.target).toMatchObject({
      part: {
        name: "Tuần 28/12\u00a0–\u00a003/01",
        income: 7_000_000,
        spent: 0,
        pay: 11_000_000,
        payOf: "Lương 7 ngày",
      },
      whole: { name: "Tháng 1/2027", income: 7_000_000, pay: 31_000_000 },
      passed: "đã qua 2 trên 31 ngày",
    });
    expect(week.of([PAY[1]])).toBeNull();
    // Seen in December, an entry dated ahead in January is none of December's.
    const early = await read({ week: "2026-12-28" }, "2026-12-30");
    expect(early.target?.whole).toMatchObject({
      name: "Tháng 12/2026",
      income: 75_000_000,
    });
  });

  it("adds up the months of a longer period that have begun and are written down", async () => {
    const { months, target } = await read({ year: "2026" }, "2027-01-02");
    expect(months).toEqual(["2026-12"]);
    expect(target?.months).toEqual([]);
    expect(plain(target?.notes)).toContain("Chỉ tính tháng đã ghi thu chi");

    const both = await read(
      { from: "2026-12-17", to: "2027-01-31" },
      "2027-01-02",
    );
    expect(both.target?.months).toMatchObject([
      {
        name: "17/12 – 31/12/2026",
        income: 55_000_000,
        spent: 30_000_000,
        pay: 30_000_000,
        payOf: "Lương 15 ngày",
      },
      { name: "Tháng 1/2027", income: 7_000_000, spent: 0, pay: 31_000_000 },
    ]);
    expect(both.target).toMatchObject({
      whole: {
        name: "17/12/2026 – 31/01/2027",
        income: 62_000_000,
        spent: 30_000_000,
        pay: 61_000_000,
        payOf: "Lương 46 ngày",
      },
      passed: "tính đến 02/01",
      ahead: null,
    });
    const whole = await read(
      { from: "2026-12-01", to: "2027-01-31" },
      "2027-02-02",
    );
    expect(whole.target?.whole.payOf).toBe("Lương 2 tháng");
    expect(plain(both.target?.notes)).toContain("phần lương của những ngày đó");
  });

  it("warns of days not marked and of people without a salary", async () => {
    const { of } = await read({ month: "2026-12" }, "2027-01-02");
    const target = of([
      due("2026-12", 62_000_000, "counted", {
        unmarked: 3,
        people: [
          { id: "1", name: "Lan", amount: 62_000_000, detail: [] },
          { id: "2", name: "Minh", amount: null, detail: [] },
        ],
      }),
    ]);
    const notes = plain(target?.notes);
    expect(notes).toContain("Còn 3 ngày chưa chấm công");
    expect(notes).toContain("Chưa gồm 1 người chưa có mức lương.");
    expect(target?.whole.payOf).toBe("Lương cả tháng của 1 người");
  });

  it("has no target without pay, before the books were kept, and for the other areas", async () => {
    const { of } = await read({ month: "2026-12" }, "2027-01-02");
    expect(of([])).toBeNull();
    expect(of([due("2026-12", 0)])).toBeNull();
    const before = await read({ date: "2026-11-10" }, "2027-01-02");
    expect(before.months).toEqual([]);
    const fish = await read({ month: "2026-12" }, "2027-01-02", ALL, "fish");
    expect(fish.months).toEqual([]);
  });
});
