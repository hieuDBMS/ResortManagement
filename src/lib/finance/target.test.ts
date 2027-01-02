// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import type { PayDue } from "@/lib/attendance/pay-due";
import type { FinanceBook } from "@/lib/finance/books";
import { parseRange } from "@/lib/finance/range";
import { inRange } from "@/lib/finance/report";
import {
  gapText,
  leftText,
  reachedOf,
  revenueTarget,
  targetMonths,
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
    const row = target!.rows[0];
    expect(target?.rows).toEqual([
      {
        name: "Tháng 12/2026",
        income: 75_000_000,
        spent: 30_000_000,
        pay: 62_000_000,
      },
    ]);
    // 45.000.000 is left: 17.000.000 too little, although more came in than the pay.
    expect(plain([leftText(row), gapText(row)])).toBe(
      "45.000.000 ₫ Thiếu 17.000.000 ₫",
    );
    expect(reachedOf(row)).toBeCloseTo(45 / 62, 6);
    expect(target?.days).toHaveLength(31);
    expect(target?.days[21]).toEqual({
      date: "2026-12-22",
      income: 10_000_000,
      spent: 30_000_000,
      left: 45_000_000,
    });
    // Enough on the 20th, and not any more on the 22nd: it is not said.
    expect(plain(target?.notes)).toBe(
      "Doanh thu cần đạt là 92.000.000 ₫, gồm chi phí đã ghi và lương. Lương tháng 12/2026 của 1 nhân viên là 62.000.000 ₫, tính từ chấm công, chưa chốt.",
    );
  });

  it("names the day from which it stays enough", async () => {
    const { target } = await read({ month: "2026-12" }, "2027-01-02", [
      ...ALL,
      entry("2026-12-28", 20_000_000),
    ]);
    expect(plain([gapText(target!.rows[0])])).toBe("Vượt 3.000.000 ₫");
    expect(plain(target?.notes)).toContain(
      "Từ ngày 28/12, tiền còn lại đã đủ trả lương.",
    );
  });

  it("calls more spent than taken in a loss: nothing reached, never a minus", async () => {
    const { target } = await read({ date: "2026-12-22" }, "2027-01-02");
    const row = target!.rows[0];
    expect(row).toMatchObject({ income: 10_000_000, spent: 30_000_000 });
    expect(reachedOf(row)).toBe(0);
    expect(plain([leftText(row), gapText(row)])).toBe(
      "Lỗ 20.000.000 ₫ Thiếu 22.000.000 ₫",
    );
  });

  it("does not count pay twice that is written down as an expense", async () => {
    const { target } = await read({ month: "2026-12" }, "2027-01-02", [
      ...ALL,
      entry("2026-12-31", -60_000_000, "Lương & bảo hiểm"),
    ]);
    expect(target?.rows[0].spent).toBe(30_000_000);
    expect(target?.days.at(-1)).toMatchObject({ spent: 0, left: 45_000_000 });
    expect(plain(target?.notes)).toContain("Khoản chi ghi là lương không trừ");
    const day = await read({ date: "2026-12-31" }, "2027-01-02", [
      ...ALL,
      entry("2026-12-31", -60_000_000, "Lương & bảo hiểm"),
    ]);
    expect(day.target?.rows.map(({ spent }) => spent)).toEqual([0, 30_000_000]);
  });

  it("says what every day to come has to leave, while the month runs", async () => {
    const { target } = await read({ month: "2027-01" }, "2027-01-02", [
      ...ALL,
      entry("2027-01-02", -5_000_000, "Thực phẩm"),
    ]);
    expect(target?.rows[0]).toMatchObject({
      income: 7_000_000,
      spent: 5_000_000,
      pay: 31_000_000,
    });
    // 29.000.000 over the 29 days left.
    expect(plain(target?.notes)).toContain(
      "Còn 29 ngày, mỗi ngày thu phải hơn chi 1.000.000 ₫ mới đủ trả lương tháng 1/2027.",
    );
    expect(plain(target?.notes)).toContain("dự kiến theo chấm công");
    const last = await read({ month: "2027-01" }, "2027-01-31");
    expect(plain(last.target?.notes)).not.toContain("Còn");
  });

  it("gives a day its part of the month, and the month up to that day", async () => {
    const { target } = await read({ date: "2026-12-20" }, "2027-01-02");
    expect(target?.rows).toEqual([
      {
        name: "Ngày 20/12/2026",
        income: 45_000_000,
        spent: 0,
        pay: 2_000_000,
      },
      {
        name: "Tháng 12/2026, đến 20/12",
        income: 65_000_000,
        spent: 0,
        pay: 62_000_000,
      },
    ]);
    expect(target).toMatchObject({ months: [], days: [] });
    const end = await read({ date: "2026-12-31" }, "2027-01-02");
    expect(end.target?.rows[1]).toEqual({
      name: "Tháng 12/2026",
      income: 75_000_000,
      spent: 30_000_000,
      pay: 62_000_000,
    });
  });

  it("splits a week over two months, and needs the pay of both", async () => {
    const week = await read({ week: "2026-12-28" }, "2027-01-02");
    expect(week.months).toEqual(["2026-12", "2027-01"]);
    // Four days of 2.000.000 and three of 1.000.000.
    expect(week.target?.rows).toEqual([
      {
        name: "Tuần 28/12/2026 – 03/01/2027",
        income: 7_000_000,
        spent: 0,
        pay: 11_000_000,
      },
      {
        name: "Tháng 1/2027, đến 02/01",
        income: 7_000_000,
        spent: 0,
        pay: 31_000_000,
      },
    ]);
    expect(week.of([PAY[1]])).toBeNull();
    // Seen in December, an entry dated ahead in January is none of December's.
    const early = await read({ week: "2026-12-28" }, "2026-12-30");
    expect(early.target?.rows[1]).toMatchObject({
      name: "Tháng 12/2026, đến 30/12",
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
    expect(both.target?.months).toEqual([
      {
        name: "17/12 – 31/12/2026",
        income: 55_000_000,
        spent: 30_000_000,
        pay: 30_000_000,
      },
      { name: "Tháng 1/2027", income: 7_000_000, spent: 0, pay: 31_000_000 },
    ]);
    expect(both.target?.rows).toEqual([
      {
        name: "17/12/2026 – 31/01/2027",
        income: 62_000_000,
        spent: 30_000_000,
        pay: 61_000_000,
      },
    ]);
    expect(plain(both.target?.notes)).toContain("phần lương của những ngày đó");
  });

  it("warns of days not marked and of people without a salary", async () => {
    const { of } = await read({ month: "2026-12" }, "2027-01-02");
    const notes = plain(
      of([
        due("2026-12", 62_000_000, "counted", {
          unmarked: 3,
          people: [
            { id: "1", name: "Lan", amount: 62_000_000, detail: [] },
            { id: "2", name: "Minh", amount: null, detail: [] },
          ],
        }),
      ])?.notes,
    );
    expect(notes).toContain("Còn 3 ngày chưa chấm công");
    expect(notes).toContain("Chưa gồm 1 người chưa có mức lương.");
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
