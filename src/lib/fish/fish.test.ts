import { describe, expect, it } from "vitest";

import { factsOf, histogram } from "@/lib/fish/analysis";
import { oddWeight, scaleError, tareOf, tareWarning } from "@/lib/fish/checks";
import { compareBox, compareLot } from "@/lib/fish/compare";
import {
  formatKg,
  formatKgDiff,
  isWholeWeight,
  parseKg,
  pressKey,
  spokenKg,
  sumKg,
  type KeypadKey,
} from "@/lib/fish/kg";
import {
  deductionText,
  fullPrice,
  incomeItems,
  likelyIncome,
  moneyOf,
} from "@/lib/fish/money";
import { shareText } from "@/lib/fish/share";
import { lotStatus, startOf } from "@/lib/fish/status";
import type { Lot, Pricing } from "@/lib/fish/types";
import { itemsTotal } from "@/lib/finance/items";
import { baskets, book, box, EVENING } from "@/test/fish-fixtures";

const typed = (keys: string) =>
  [...keys].reduce(
    (text, key) => pressKey(text, (key === "<" ? "back" : key) as KeypadKey),
    "",
  );

describe("weights", () => {
  it("adds up without the errors of decimal numbers", () => {
    expect(sumKg([0.1, 0.2])).toBe(0.3);
    expect(sumKg(Array.from({ length: 1000 }, () => 15.1))).toBe(15_100);
  });

  it.each([
    ["15", 15],
    ["15,5", 15.5],
    ["15.25", 15.25],
    [" 7 ", 7],
    ["0", null],
    ["", null],
    ["1.234,5", null],
    ["15,555", null],
    ["9999", null],
  ])("reads %j as %s", (text, kg) => expect(parseKg(text)).toBe(kg));

  it("types on the keypad", () => {
    expect(typed("155")).toBe("155");
    expect(typed("15,5")).toBe("15,5");
    expect(typed("15,,5")).toBe("15,5");
    expect(typed(",5")).toBe("0,5");
    expect(typed("15,255")).toBe("15,25");
    expect(typed("12345")).toBe("1234");
    expect(typed("15<")).toBe("1");
  });

  it("knows a whole weight of two digits", () => {
    expect(["08", "17"].every(isWholeWeight)).toBe(true);
    expect(["1", "1,", "175", "17,"].some(isWholeWeight)).toBe(false);
  });

  it("shows and says them", () => {
    expect(formatKg(1234.5)).toBe("1.234,5");
    expect([1.5, -0.5, 0].map(formatKgDiff)).toEqual(["+1,5", "−0,5", "0"]);
    expect(spokenKg(15.5)).toBe("15 phẩy 5 ký");
  });
});

describe("the money of a lot (FR-W06)", () => {
  const terms = (pricing: Pricing, more: Partial<Lot> = {}) =>
    book([], [], { pricing, ...more }).lot;
  const boxes = [
    { grade: "a", price: null, count: 10, kg: 150.5 },
    { grade: "a", price: null, count: 10, kg: 149.5 },
    { grade: "b", price: null, count: 5, kg: 50 },
  ];
  const A = { id: "a", name: "Cá đạt", price: 30_000 };
  const B = { id: "b", name: "Cá dạt", price: 12_000 };

  it("counts each grade at its own price", () => {
    const money = moneyOf(terms({ mode: "grade", grades: [A, B] }), boxes);
    expect(money).toMatchObject({ count: 25, gross: 350, net: 350 });
    expect(
      money.lines.map(({ name, kg, amount }) => [name, kg, amount]),
    ).toEqual([
      ["Cá đạt", 300, 9_000_000],
      ["Cá dạt", 50, 600_000],
    ]);
    expect(money.total).toBe(9_600_000);
  });

  it("takes a price that one box has of its own", () => {
    const [first, ...rest] = boxes;
    const money = moneyOf(terms({ mode: "grade", grades: [A, B] }), [
      { ...first, price: 28_000 },
      ...rest,
    ]);
    expect(money.total).toBe(150 * 28_000 + 149 * 30_000 + 50 * 12_000);
  });

  it("settles whole kilos, as traders do, unless the lot counts the fractions", () => {
    const all = [{ grade: "a", price: null, count: 40, kg: 805 }];
    const lot = terms({ mode: "grade", grades: [A] }, { shrink_pct: 1.5 });
    const money = moneyOf(lot, all);
    expect(money).toMatchObject({ shrink: 12.08, net: 792.92, paid: 792 });
    expect(money.total).toBe(792 * 30_000);
    expect(money.average).toBe(30_000);
    expect(deductionText(money, lot)).toBe(
      "805 kg − 12,08 kg hao (1,5%) = 792,92 kg, tính 792 kg",
    );
    const exact = { ...lot, pricing: { ...lot.pricing, exact: true } };
    expect(moneyOf(exact, all)).toMatchObject({
      paid: 792.92,
      total: 792.92 * 30_000,
    });
    expect(deductionText(moneyOf(exact, all), exact)).toBe(
      "805 kg − 12,08 kg hao (1,5%) = 792,92 kg",
    );
  });

  it("drops the fraction from the dearer fish when a share is of a lower grade", () => {
    const all = [{ grade: "a", price: null, count: 40, kg: 805 }];
    const pricing: Pricing = { mode: "ratio", grades: [A, { ...B, pct: 4.7 }] };
    const kilos = (more: Partial<Pricing>) =>
      moneyOf(terms({ ...pricing, ...more }), all).lines.map((l) => l.kg);
    // 4.7% of 805 kg is 37.835 kg.
    expect(kilos({})).toEqual([767, 38]);
    expect(kilos({ exact: true })).toEqual([767.16, 37.84]);
  });

  it("says that half a kilo is not paid for, also when nothing else is taken off", () => {
    const half = [{ grade: "a", price: null, count: 3, kg: 47.5 }];
    const lot = terms({ mode: "grade", grades: [A] });
    expect(deductionText(moneyOf(lot, half), lot)).toBe("47,5 kg, tính 47 kg");
    const lump = terms({ mode: "lump", grades: [A], lump: 900_000 });
    expect(deductionText(moneyOf(lump, half), lump)).toBeNull();
  });

  it("knows an income that was written down by hand already", () => {
    const income = (amount: number, taken = false) => ({ amount, taken });
    const near = income(23_750_000);
    expect(likelyIncome([income(9_000_000), near], 23_760_000)).toBe(near);
    expect(likelyIncome([income(23_600_000), near], 23_760_000)).toBe(near);
    // Another lot has it, it is another sum, or nobody knows the money yet.
    expect(
      likelyIncome([{ ...near, taken: true }], 23_760_000),
    ).toBeUndefined();
    expect(likelyIncome([income(23_000_000)], 23_760_000)).toBeUndefined();
    expect(likelyIncome([near], null)).toBeUndefined();
  });

  it("takes off the baskets first, then the water", () => {
    const lot = terms(
      { mode: "grade", grades: [A] },
      { tare_kg: 1.2, shrink_pct: 2 },
    );
    const money = moneyOf(lot, [{ ...boxes[0], count: 10, kg: 212 }]);
    expect(money).toMatchObject({ tare: 12, shrink: 4, net: 196 });
    expect(money.total).toBe(5_880_000);
    expect(deductionText(money, lot)).toBe(
      "212 kg − 12 kg rổ − 4 kg hao (2%) = 196 kg",
    );
  });

  it("splits the fish by a share, or by kilos, of the second grade", () => {
    const all = [{ grade: "a", price: null, count: 20, kg: 1000 }];
    const ratio = moneyOf(
      terms({ mode: "ratio", grades: [A, { ...B, pct: 5.5 }] }),
      all,
    );
    expect(ratio.lines.map((line) => line.kg)).toEqual([945, 55]);
    expect(ratio.total).toBe(945 * 30_000 + 55 * 12_000);
    const split = moneyOf(
      terms({ mode: "split", grades: [A, { ...B, kg: 120 }] }),
      all,
    );
    expect(split.lines.map((line) => line.kg)).toEqual([880, 120]);
  });

  it("never shows money while a price is missing", () => {
    const money = moneyOf(
      terms(
        { mode: "grade", grades: [A, { ...B, price: null }] },
        { advance: 5 },
      ),
      boxes,
    );
    expect(money).toMatchObject({ total: null, left: null, average: null });
    expect(moneyOf(terms({ mode: "grade", grades: [A] }), []).total).toBeNull();
    expect(
      moneyOf(terms({ mode: "lump", grades: [A], lump: null }), boxes).total,
    ).toBeNull();
  });

  it("says what is left after the advance, and after the cost", () => {
    const money = moneyOf(
      terms(
        { mode: "lump", grades: [A], lump: 10_000_000 },
        { advance: 2_000_000, cost: 1_500_000 },
      ),
      boxes,
    );
    expect(money).toMatchObject({
      total: 10_000_000,
      left: 8_000_000,
      profit: 8_500_000,
    });
  });

  it("gives an income whose items add up to the same money", () => {
    const uneven = [
      { grade: "a", price: null, count: 3, kg: 47.33 },
      { grade: "b", price: null, count: 1, kg: 8.17 },
    ];
    const pricing: Pricing = {
      mode: "grade",
      grades: [{ ...A, price: 33_500 }, B],
    };
    const money = moneyOf(terms(pricing, { shrink_pct: 1.5 }), uneven);
    expect(itemsTotal(incomeItems(money))).toBe(money.total);
    const lump = moneyOf(terms({ ...pricing, mode: "lump", lump: 7 }), uneven);
    expect(incomeItems(lump)).toEqual([
      { name: "Cá bán mão", quantity: 1, unit: "đợt", unit_price: 7 },
    ]);
  });

  it("reads a price as people say it", () => {
    expect([45, 45_000, 0, 999].map(fullPrice)).toEqual([
      45_000, 45_000, 0, 999_000,
    ]);
  });
});

describe("beside the trader's book (FR-W07)", () => {
  const view = (
    weights: number[],
    trader_baskets: number | null,
    trader_kg: number | null,
  ) =>
    book([box("a", 1, { trader_baskets, trader_kg })], baskets("a", weights))
      .views[0];

  it("agrees, or says nothing while nothing is written down", () => {
    expect(compareBox(view([10, 20], 2, 30))).toEqual({
      count: 0,
      kg: 0,
      hint: null,
    });
    expect(compareBox(view([10, 20], null, null))).toEqual({
      count: null,
      kg: null,
      hint: null,
    });
  });

  it("finds the basket that the trader left out", () => {
    const { count, kg, hint } = compareBox(view([15, 17, 15], 2, 30));
    expect([count, kg]).toEqual([1, 17]);
    expect(hint).toMatch(/rổ 17 kg: xem rổ 2/);
  });

  it("finds two digits that were turned round", () => {
    expect(compareBox(view([15, 34, 12], 3, 70)).hint).toMatch(
      /rổ 2: 34 hay 43 kg/,
    );
  });

  it("says when a basket may be missing on our side", () => {
    expect(compareBox(view([15, 12], 3, 45)).hint).toMatch(
      /Mình có thể sót một rổ 18 kg/,
    );
  });

  it("adds up the boxes that were compared", () => {
    const { views } = book(
      [
        box("a", 1, { trader_kg: 25, trader_baskets: 2 }),
        box("b", 2, { trader_kg: 21 }),
        box("c", 3),
      ],
      ["a", "b", "c"].flatMap((id) => baskets(id, [10, 10])),
    );
    expect(compareLot(views)).toEqual({
      boxes: 2,
      complete: false,
      kg: -6,
      count: 0,
    });
  });
});

describe("a second look (FR-W05, FR-W08)", () => {
  const steady = baskets("a", [15, 16, 14, 15, 17, 15]);
  const now = steady.at(-1)!.weighed_at;

  it("asks about a weight that was typed twice in a row", () => {
    expect(oddWeight(15, steady, now + 1500)).toMatch(/Có thêm một rổ nữa/);
    expect(oddWeight(15, steady, now + 20_000)).toBeNull();
    expect(oddWeight(16, steady, now + 1500)).toBeNull();
  });

  it("asks about a slip of the finger, not about an ordinary basket", () => {
    expect(oddWeight(150, steady, now + 20_000)).toMatch(/nặng hơn hẳn/);
    expect(oddWeight(1.5, steady, now + 20_000)).toMatch(/nhẹ hơn hẳn/);
    expect(oddWeight(30, steady, now + 20_000)).toBeNull();
  });

  it("asks about a forgotten comma from the first basket on", () => {
    expect(oddWeight(400, [], now)).toMatch(/thiếu dấu phẩy/);
    expect(oddWeight(45, [], now)).toBeNull();
    const few = steady.slice(0, 3);
    expect(oddWeight(150, few, now + 90_000)).toMatch(/nặng hơn hẳn/);
    expect(oddWeight(1.5, few, now + 90_000)).toMatch(/nhẹ hơn hẳn/);
    // The first baskets may differ a lot: half full, or another size of fish.
    expect(oddWeight(45, few, now + 90_000)).toBeNull();
    expect(oddWeight(4, few, now + 90_000)).toBeNull();
  });

  it("works out the empty basket, and notices lighter ones", () => {
    const first = { at: 1, baskets: 10, kg: 14 };
    expect(tareOf([first, { at: 2, baskets: 5, kg: 7.3 }])).toBe(1.42);
    expect(tareOf([])).toBe(0);
    expect(tareWarning([first, { at: 2, baskets: 10, kg: 14.5 }])).toBeNull();
    expect(tareWarning([first, { at: 2, baskets: 10, kg: 10 }])).toMatch(
      /nhẹ hơn lần đầu 0,4 kg/,
    );
  });

  it("measures the trader's scale", () => {
    expect(scaleError([])).toBeNull();
    expect(scaleError([{ at: 1, real: 25, shown: 24.5 }])).toBeCloseTo(-0.02);
  });
});

describe("the night in figures (FR-W09)", () => {
  it("leaves the breaks out of the speed", () => {
    const rows = [
      ...baskets("a", [10, 20, 30, 40]),
      ...baskets("b", [20, 20, 20, 20], EVENING + 3_600_000),
    ];
    expect(factsOf(rows)).toMatchObject({
      minutes: 2,
      perHour: 240,
      average: 22.5,
      lightest: 10,
      heaviest: 40,
      days: [{ date: "2026-11-03", count: 8, kg: 180 }],
    });
    expect(factsOf([])).toBeNull();
  });

  it("tells the two days of a night apart", () => {
    const late = baskets("a", [10, 10], Date.UTC(2026, 10, 3, 16, 59, 50));
    expect(factsOf(late)?.days.map((day) => day.date)).toEqual([
      "2026-11-03",
      "2026-11-04",
    ]);
  });

  it("puts every basket into one bar", () => {
    const bars = histogram(baskets("a", [3, 8.5, 15, 15.9, 40]));
    expect(bars.reduce((sum, bar) => sum + bar.count, 0)).toBe(5);
    expect(bars.length).toBeLessThanOrEqual(12);
    expect(histogram([])).toEqual([]);
  });
});

describe("a lot in words", () => {
  const priced: Pricing = {
    mode: "grade",
    grades: [{ id: "a", name: "Cá đạt", price: 30_000 }],
  };

  it("fits into a message (FR-W10)", () => {
    const { lot, views } = book(
      [box("a", 1), box("b", 2)],
      [...baskets("a", [10, 20]), ...baskets("b", [15.5])],
      {
        number: "CC-2611-0001",
        buyer_name: "Anh Ba",
        pricing: priced,
        advance: 350_000,
      },
    );
    const money = moneyOf(
      lot,
      views.map((v) => ({ ...v, count: v.baskets.length })),
    );
    const text = shareText("Khu nghỉ", lot, views, money);
    expect(text.split("\n")).toEqual([
      "PHIẾU CÂN CÁ CC-2611-0001",
      "Khu nghỉ · 03/11/2026",
      "Thương lái: Anh Ba",
      "",
      "Hộp 1: 2 rổ, 30 kg",
      "Hộp 2: 1 rổ, 15,5 kg",
      "",
      "Tổng: 2 hộp, 3 rổ, 45,5 kg",
      "45,5 kg, tính 45 kg",
      expect.stringMatching(/^Cá đạt: 45 kg × 30\.000\s₫ = 1\.350\.000\s₫$/),
      expect.stringMatching(/^Thành tiền: 1\.350\.000\s₫$/),
      expect.stringMatching(/^Đã đặt cọc: 350\.000\s₫$/),
      expect.stringMatching(/^Còn lại: 1\.000\.000\s₫$/),
    ]);
  });

  it("has one status at a time", () => {
    const open = book([], []).lot;
    const income = { id: "i", number: "", income_date: "", amount: 1 };
    const labels = [
      open,
      { ...open, closed_at: "x" },
      { ...open, income },
      { ...open, income, deleted_at: "x" },
    ].map((lot) => lotStatus(lot).label);
    expect(labels).toEqual(["Đang cân", "Đã chốt", "Đã ghi thu", "Đã xóa"]);
  });

  it("starts the next one as the last was sold, without its trader or its share", () => {
    const last = book([], [], {
      buyer_name: "Anh Ba",
      box_size: 480,
      shrink_pct: 2,
      pricing: {
        mode: "ratio",
        grades: [
          { id: "a", name: "Cá đạt", price: 30_000 },
          { id: "b", name: "Cá dạt", price: 9000, pct: 6 },
        ],
      },
    }).lot;
    expect(startOf(last)).toEqual({
      box_rule: "kg",
      box_size: 480,
      tare_kg: 0,
      shrink_pct: 2,
      pricing: {
        mode: "grade",
        grades: [
          { id: "a", name: "Cá đạt", price: 30_000, pct: null, kg: null },
        ],
      },
    });
    expect(startOf(undefined)).toEqual({});
    const exact = { ...last, pricing: { ...last.pricing, exact: true } };
    expect(startOf(exact).pricing?.exact).toBe(true);
  });

  it("starts the next one with the count at which boxes were changed by hand", () => {
    const last = book([], [], { box_rule: "manual", box_size: 500 }).lot;
    const next = (...counts: number[]) => {
      const boxes = counts.map((baskets) => ({ baskets }));
      const { box_rule, box_size } = startOf({ ...last, boxes });
      return [box_rule, box_size];
    };
    expect(next(25, 25, 25, 17)).toEqual(["baskets", 25]);
    expect(next(25, 24, 25, 25, 3)).toEqual(["baskets", 25]);
    expect(next(31, 18, 40, 25)).toEqual(["manual", 500]);
    expect(next(25, 25)).toEqual(["manual", 500]);
    expect(next()).toEqual(["manual", 500]);
  });
});
