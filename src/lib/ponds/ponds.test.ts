import { describe, expect, it } from "vitest";

import { cropState, outlookOf } from "@/lib/ponds/crop";
import { feedCut, feedPercent } from "@/lib/ponds/feeding";
import {
  dayOfSize,
  growthRate,
  sizeAfter,
  sizeOn,
  USUAL_RATE,
} from "@/lib/ponds/growth";
import { preparation } from "@/lib/ponds/steps";
import {
  adviceNow,
  beforeSale,
  preparationOf,
  swingOf,
  tasksOf,
  waterReady,
} from "@/lib/ponds/tasks";
import {
  doseOf,
  levelOf,
  MEASURE_ORDER,
  roundDose,
  toxicAmmonia,
  waterAdvice,
} from "@/lib/ponds/water";
import { cropBoard, kindTotal, POND, reading } from "@/test/pond-fixtures";

describe("water (FR-N05)", () => {
  it("goes by the ranges of the logbook", () => {
    expect(levelOf("ph", 7.5)).toEqual({ label: "Tốt", tone: "good" });
    expect(levelOf("ph", 8.5).label).toBe("Tốt");
    expect(levelOf("ph", 7.4).label).toBe("Hơi thấp");
    expect(levelOf("ph", 6.2)).toEqual({ label: "Quá thấp", tone: "critical" });
    expect(levelOf("ph", 9.3).label).toBe("Quá cao");
    expect(levelOf("alkalinity", 80).label).toBe("Tốt");
    expect(levelOf("alkalinity", 45).label).toBe("Quá thấp");
    // "> 5 mg/L" and "< 0,25": the limit itself is not good yet.
    expect(levelOf("oxygen", 5).label).toBe("Hơi thấp");
    expect(levelOf("oxygen", 2).label).toBe("Quá thấp");
    expect(levelOf("iron", 0.25).label).toBe("Hơi cao");
    expect(levelOf("iron", 0.24).label).toBe("Tốt");
    expect(levelOf("nitrite", 1.5).label).toBe("Quá cao");
  });

  it("knows how much of the ammonia is poison", () => {
    // Emerson et al.: 0.57 % at pH 7 and 25 °C, 7.4 % at pH 8 and 30 °C.
    expect(toxicAmmonia(1, 7, 25)).toBeCloseTo(0.0057, 3);
    expect(toxicAmmonia(1, 8, 30)).toBeCloseTo(0.0744, 3);
  });

  it("gives doses for the pond itself, as sacks are poured", () => {
    // 4500 m³: 2 to 3 kg for 100 m³.
    expect(doseOf(2, 3, 45)).toBe("90–140 kg");
    expect(roundDose(23.4)).toBe(23);
    expect(roundDose(4.37)).toBe(4.4);
    const [advice] = waterAdvice({ ph: { value: 6.1 } }, POND);
    expect(advice.level).toBe("bad");
    expect(advice.title).toBe("pH 6,1, nước bị phèn");
    expect(advice.steps.join(" ")).toContain("90–140 kg");
    expect(advice.steps.join(" ")).toContain("Không dùng vôi nóng");
  });

  it("says nothing about good water, and puts danger first", () => {
    expect(
      waterAdvice({ ph: { value: 7.9 }, iron: { value: 0.1 } }, POND),
    ).toEqual([]);
    expect(
      waterAdvice(
        {
          ph: { value: 7.2 },
          oxygen: { value: 2.1 },
          clarity: { value: 45 },
        },
        POND,
      ).map(({ measure }) => measure),
    ).toEqual(["oxygen", "ph", "clarity"]);
  });

  it("does not ask for lime while there is ammonia", () => {
    const steps = waterAdvice(
      { ph: { value: 7.2 }, ammonia: { value: 0.8 } },
      POND,
    ).find(({ measure }) => measure === "ph")!.steps;
    expect(steps[0]).toMatch(/hạ NH₃ trước/);
  });

  it("raises kiềm by a step of twenty at most", () => {
    const [advice] = waterAdvice({ alkalinity: { value: 40 } }, POND);
    // 20 mg/L × 1,68 × 4500 m³ = 151 kg.
    expect(advice.steps[1]).toContain("khoảng 150 kg nâng được 20 mg/L");
  });

  it("has a word for every reading that is off", () => {
    const wrong = {
      ph: 9.5,
      alkalinity: 200,
      iron: 2,
      oxygen: 1,
      ammonia: 3,
      nitrite: 3,
      temperature: 37,
      clarity: 10,
    };
    for (const measure of MEASURE_ORDER) {
      const [advice] = waterAdvice(
        { [measure]: { value: wrong[measure] } },
        POND,
      );
      expect(advice, measure).toMatchObject({ measure, level: "bad" });
      expect(advice.steps.length).toBeGreaterThan(0);
    }
  });
});

describe("growth (FR-N07)", () => {
  it("takes a young fish to half a kilo in seven months", () => {
    expect(sizeAfter(2, USUAL_RATE, 210)).toBeGreaterThan(480);
    expect(sizeAfter(2, USUAL_RATE, 210)).toBeLessThan(540);
  });

  it("learns from the weighings, not from two of the same week", () => {
    const points = [
      { day: "2027-01-10", grams: 8 },
      { day: "2027-02-09", grams: 27 },
      { day: "2027-02-12", grams: 27 },
    ];
    // 2 → 3 in thirty-three days.
    expect(growthRate(points)).toBeCloseTo(1 / 33, 4);
    expect(growthRate(points.slice(0, 1))).toBeNull();
    // Smaller than before: they do not grow, but never backwards.
    expect(
      growthRate([
        { day: "2027-01-10", grams: 30 },
        { day: "2027-02-10", grams: 20 },
      ]),
    ).toBe(0);
  });

  it("reads the size of any day off the weighings", () => {
    const points = [
      { day: "2027-01-10", grams: 8 },
      { day: "2027-02-09", grams: 64 },
    ];
    expect(sizeOn(points, 0.05, "2027-01-25")).toBeCloseTo(27);
    expect(sizeOn(points, 0.05, "2027-03-01")).toBeCloseTo(125);
    expect(sizeOn(points, 0.05, "2027-01-01")).toBe(8);
  });

  it("says when they are large enough, or that they never will be", () => {
    const now = { day: "2027-03-01", grams: 125 };
    expect(dayOfSize(now, 0.05, 216)).toBe("2027-03-21");
    expect(dayOfSize(now, 0.05, 100)).toBe("2027-03-01");
    expect(dayOfSize(now, 0, 216)).toBeNull();
    expect(dayOfSize(now, 0.001, 600)).toBeNull();
  });
});

describe("feed (FR-N06)", () => {
  it("follows the table of the FAO and the line between its sizes", () => {
    expect(feedPercent(0.5)).toBe(11);
    expect(feedPercent(100)).toBe(2.6);
    expect(feedPercent(80)).toBeCloseTo(2.8);
    expect(feedPercent(2000)).toBe(1.3);
  });

  it("cuts for the strongest reason only, and forgets old readings", () => {
    const today = "2027-03-01";
    const latest = {
      ph: { value: 6.2, day: today, at: null },
      oxygen: { value: 4, day: today, at: null },
    };
    const rain = [
      {
        kind: "rain" as const,
        step: null,
        item: null,
        day: today,
        withdrawal_days: null,
      },
    ];
    expect(feedCut({ latest, care: rain }, today)).toEqual({
      share: 0.5,
      reason: "pH quá thấp",
    });
    expect(feedCut({ latest: {}, care: rain }, today)?.share).toBe(0.7);
    expect(
      feedCut(
        {
          latest: { ph: { value: 6.2, day: "2027-02-20", at: null } },
          care: [],
        },
        today,
      ),
    ).toBeNull();
    expect(
      feedCut(
        { latest: { oxygen: { value: 2, day: today, at: null } }, care: [] },
        today,
      )?.share,
    ).toBe(0);
  });
});

describe("a crop (FR-N10)", () => {
  // Two months: 8 g → 64 g on 9 March, sampled with 40 fish of 2.56 kg.
  const board = cropBoard({
    totals: {
      feed: kindTotal({ entries: 100, kg: 420, money: 8_400_000 }),
      loss: kindTotal({ fish: 200 }),
      treatment: kindTotal({ money: 600_000, unpriced: 2 }),
    },
    samples: [{ day: "2027-03-11", fish: 40, kg: 2.56 }],
    days: [{ day: "2027-03-11", feed: 5, dead: 0 }],
  });
  const state = cropState(board, POND, "2027-03-11");

  it("counts days, fish and kilos", () => {
    expect(state.stage).toBe("growing");
    expect(state.day).toBe(61);
    // A tenth is expected to be gone after the first month, more than was counted.
    expect(state.alive).toBe(5400);
    expect(state.grams).toBeCloseTo(64);
    expect(state.kg).toBeCloseTo(345.6);
    expect(state.density).toBe(2);
    expect(state.measured).toBe(true);
    expect(state.slow).toBe(false);
  });

  it("believes a count of dead fish that is higher than expected", () => {
    const worse = cropBoard({
      ...board,
      totals: { ...board.totals, loss: kindTotal({ fish: 1500 }) },
    });
    expect(cropState(worse, POND, "2027-03-11").alive).toBe(4500);
  });

  it("does not take off the losses of a month on the first day", () => {
    expect(cropState(cropBoard(), POND, "2027-01-10").alive).toBe(5980);
  });

  it("feeds what fish of that size eat", () => {
    // 345,6 kg × 2,96 %.
    expect(state.feed.advice).toMatchObject({ kg: 10, meals: 3, cut: null });
    expect(state.feed.today).toBe(5);
  });

  it("works out FCR and the cost of a kilo", () => {
    // 420 / (345,6 − 48).
    expect(state.fcr).toBeCloseTo(1.41, 2);
    expect(state.cost.total).toBe(12_000_000);
    expect(state.cost.unpriced).toBe(2);
    // Fish of 64 g say nothing yet about what a kilo costs.
    expect(state.cost.perKg).toBeNull();
    const half = { ...board, crop: { ...board.crop, target_grams: 120 } };
    expect(cropState(half, POND, "2027-03-11").cost.perKg).toBe(34_722);
    // Without a weighing there is no FCR to speak of.
    expect(
      cropState(cropBoard({ totals: board.totals }), POND, "2027-03-11").fcr,
    ).toBeNull();
  });

  it("looks ahead to the size to sell at", () => {
    const outlook = outlookOf(board, state, POND, "2027-03-11")!;
    expect(outlook.reached).toBe(false);
    // From 4 to 8,434 at a thirtieth a day.
    expect(outlook.target!.days).toBe(134);
    expect(outlook.target!.day).toBe("2027-07-23");
    expect(outlook.target!.kg).toBeCloseTo((5400 * 602) / 1000, -2);
    expect(outlook.now.money).toBe(10_368_000);
    expect(outlook.now.result).toBe(-1_632_000);
    expect(outlook.target!.result).toBeGreaterThan(0);
    expect(outlook.nextDay.money).toBeGreaterThan(0);
  });

  it("says nothing about money nobody gave a price for", () => {
    const silent = cropBoard({ ...board, crop: { sale_price: null } });
    const outlook = outlookOf(silent, state, POND, "2027-03-11")!;
    expect(outlook.now.money).toBeNull();
    expect(outlook.target!.result).toBeNull();
    expect(outlook.nextDay.money).toBeNull();
  });

  it("takes what was sold out of the pond, and its money from the weighing book", () => {
    const lots = [
      {
        id: "lot",
        label: "CC-1",
        day: "2027-03-11",
        kg: 128,
        money: 3_840_000,
        pond: "Ao 1",
      },
    ];
    const sold = cropBoard({
      ...board,
      harvests: [
        { id: "h1", day: "2027-03-11", kg: null, price: null, lot_id: "lot" },
        { id: "h2", day: "2027-03-11", kg: 64, price: null, lot_id: null },
        // Deleted from the weighing book since.
        { id: "h3", day: "2027-03-11", kg: null, price: null, lot_id: "gone" },
      ],
    });
    const after = cropState(sold, POND, "2027-03-11", lots);
    expect(after.alive).toBe(5400 - 3000);
    expect(after.sold).toEqual({ kg: 192, money: 3_840_000, unpriced: 1 });
    expect(after.result).toBe(3_840_000 - 12_000_000);
    // Sold fish were fed as well.
    expect(after.fcr).toBeCloseTo(state.fcr!, 5);
  });

  it("ends with an empty pond", () => {
    const ended = cropState(
      cropBoard({
        ...board,
        crop: { ended_on: "2027-03-12" },
        harvests: [
          { id: "h", day: "2027-03-12", kg: 340, price: 30000, lot_id: null },
        ],
      }),
      POND,
      "2027-05-01",
    );
    expect(ended).toMatchObject({ stage: "ended", alive: 0, kg: 0, day: 62 });
    expect(ended.fcr).toBeCloseTo(420 / (340 - 48));
    expect(ended.result).toBe(340 * 30000 - 12_000_000);
    expect(ended.feed.advice).toBeNull();
  });

  it("keeps fish from being sold while a medicine is in them", () => {
    const treated = cropBoard({
      ...board,
      care: [
        {
          kind: "medicine",
          step: "medicine",
          item: "Thuốc A",
          day: "2027-03-05",
          withdrawal_days: 14,
        },
      ],
    });
    const { withdrawal } = cropState(treated, POND, "2027-03-11");
    expect(withdrawal).toEqual({ item: "Thuốc A", until: "2027-03-19" });
    expect(cropState(treated, POND, "2027-03-19").withdrawal).toBeNull();
    // Big enough sooner, but the medicine decides.
    const big = { ...treated, crop: { ...treated.crop, target_grams: 50 } };
    const at = (day: string) =>
      outlookOf(big, cropState(big, POND, day), POND, day)!;
    expect(at("2027-03-11")).toMatchObject({
      reached: true,
      sellOn: "2027-03-19",
    });
    expect(at("2027-03-19").sellOn).toBe("2027-03-19");
    expect(beforeSale(cropState(treated, POND, "2027-03-11"))[0]).toContain(
      "Chưa bán trước 19/03",
    );
  });
});

describe("preparation (FR-N03)", () => {
  it("washes an acid pond out and never dries it", () => {
    const steps = preparation(POND, true);
    expect(steps.map(({ id }) => id)).toEqual([
      "drain",
      "flush",
      "lime-bottom",
      "lime-bank",
      "fill",
      "color",
      "trial",
    ]);
    // 3000 m²: 15 to 20 kg for 100 m².
    expect(steps[2].title).toBe("Bón vôi đáy ao 450–600 kg");
    expect(steps[2].amount).toBe(530);
    expect(steps[3].how).toContain("50–70 kg");
    expect(preparation(POND, false)[3].how).toContain("10–15 kg");
  });

  it("dries an ordinary one, with half the lime", () => {
    const steps = preparation({ ...POND, acid: "light" }, true);
    expect(steps[1].id).toBe("dry");
    expect(steps[2].title).toBe("Bón vôi đáy ao 210–300 kg");
  });

  const care = (step: string, day: string) => ({
    kind: "prepare" as const,
    step,
    item: null,
    day,
    withdrawal_days: null,
  });
  const empty = {
    stocked_on: null,
    stocked_count: null,
    stocked_grams: null,
    seed_cost: null,
  };

  it("leads from step to step, and lets fish in only when the water is fit", () => {
    const at = (values: Parameters<typeof cropBoard>[0]) => {
      const board = cropBoard({ ...values, crop: empty });
      return tasksOf(board, cropState(board, POND, "2027-01-08"), POND, {
        today: "2027-01-08",
        hour: 9,
        isFirst: true,
      }).map(({ id }) => id);
    };
    expect(at({})).toEqual(["drain"]);
    expect(at({ care: [care("drain", "2026-12-21")] })).toEqual(["flush"]);
    const all = preparation(POND, true).map(({ id }) => care(id, "2027-01-06"));
    expect(at({ care: all })).toEqual(["ready-read"]);
    const good = {
      ph: { value: 7.8, day: "2027-01-07", at: null },
      alkalinity: { value: 90, day: "2027-01-07", at: null },
      iron: { value: 0.1, day: "2027-01-07", at: null },
    };
    expect(at({ care: all, latest: good })).toEqual(["stock"]);
    expect(
      at({ care: all, latest: { ...good, ph: { ...good.ph, value: 6 } } }),
    ).toEqual(["water-ph", "ready-wrong"]);
  });

  it("marks what is done with its day", () => {
    const board = cropBoard({
      crop: empty,
      care: [care("drain", "2026-12-21")],
    });
    expect(preparationOf(board, POND, true)[0].done).toBe("2026-12-21");
    expect(waterReady(board, "2027-01-08").missing).toEqual([
      "ph",
      "alkalinity",
      "iron",
    ]);
  });
});

describe("what to do today (FR-N08)", () => {
  const today = "2027-03-11";
  const now = (values: Parameters<typeof cropBoard>[0], hour = 9) => {
    const board = cropBoard(values);
    return tasksOf(board, cropState(board, POND, today), POND, {
      today,
      hour,
      isFirst: false,
    });
  };
  const ids = (...args: Parameters<typeof now>) =>
    now(...args).map(({ id }) => id);

  it("asks for everything that is due", () => {
    expect(ids({})).toEqual(["feed", "ph", "kit", "sample", "lime", "vitamin"]);
  });

  const inOrder = {
    samples: [{ day: "2027-03-09", fish: 40, kg: 2.56 }],
    days: [{ day: today, feed: 11, dead: 0 }],
    water: [reading(today, "08:00:00", { ph: 7.8 })],
    latest: Object.fromEntries(
      Object.entries({
        ph: 7.8,
        alkalinity: 100,
        iron: 0.1,
        ammonia: 0.1,
        nitrite: 0.1,
      }).map(([key, value]) => [key, { value, day: today, at: "08:00:00" }]),
    ),
    care: ["lime-water", "vitamin-c"].map((step) => ({
      kind: "treatment" as const,
      step,
      item: null,
      day: "2027-03-08",
      withdrawal_days: null,
    })),
  };

  it("asks for nothing when all is done, until the afternoon", () => {
    expect(ids(inOrder)).toEqual([]);
    expect(ids(inOrder, 16)).toEqual(["ph-afternoon"]);
  });

  it("puts bad water first and says how much feed is left", () => {
    const tasks = now({
      ...inOrder,
      days: [{ day: today, feed: 3, dead: 0 }],
      latest: {
        ...inOrder.latest,
        ph: { value: 6, day: today, at: "08:00:00" },
      },
      water: [reading(today, "08:00:00", { ph: 6 })],
    });
    expect(tasks[0]).toMatchObject({
      id: "water-ph",
      urgent: true,
      step: "lime-water",
    });
    expect(tasks[1].title).toMatch(/^Cho ăn thêm \d/);
  });

  it("limes water that is a little sour, then asks to read it again", () => {
    const sour = (limed: string | null, ph = 6.9, ammonia = 0.1) => ({
      ...inOrder,
      latest: {
        ...inOrder.latest,
        ph: { value: ph, day: "2027-03-10", at: "16:00:00" },
        alkalinity: { value: 60, day: "2027-03-10", at: null },
        ammonia: { value: ammonia, day: "2027-03-10", at: null },
      },
      care: limed
        ? [...inOrder.care.slice(1), { ...inOrder.care[0], day: limed }]
        : inOrder.care,
    });
    const [lime, ...rest] = now(sour(null));
    expect(lime).toMatchObject({ id: "lime", step: "lime-water" });
    expect(lime.title).toBe("Bón vôi 45–90 kg");
    expect(lime.detail).toMatch(/^pH 6,9, nước bị phèn/);
    expect(rest).toEqual([]);
    // Limed yesterday: only a new reading can say more. pH is read every day anyway.
    expect(ids(sour("2027-03-10"))).toEqual(["again"]);
    expect(now(sour("2027-03-10"))[0].title).toBe("Đo lại pH, Kiềm");
    expect(ids({ ...sour("2027-03-10"), water: [] })).toEqual(["ph", "again"]);
    // Limed today: nothing more today, however bad it was.
    expect(ids(sour(today, 6))).toEqual([]);
    // Lime makes ammonia worse.
    expect(ids(sour(null, 6.9, 0.8))).toEqual([]);
  });

  it("sends somebody to the banks after heavy rain, once", () => {
    const rain = {
      kind: "rain" as const,
      step: null,
      item: null,
      day: today,
      withdrawal_days: null,
    };
    expect(ids({ ...inOrder, care: [...inOrder.care, rain] })).toEqual([
      "rain",
      // Less feed, and eleven kilos were given.
    ]);
    expect(
      ids({
        ...inOrder,
        care: [
          ...inOrder.care,
          rain,
          { ...rain, kind: "treatment", step: "lime-bank" },
        ],
      }),
    ).toEqual([]);
  });

  it("notices pH that goes up and down within a day", () => {
    const water = [
      reading(today, "08:00:00", { ph: 7.1 }),
      reading(today, "16:30:00", { ph: 8.6 }),
    ];
    expect(swingOf(water, today)).toEqual({ day: today, low: 7.1, high: 8.6 });
    const advice = adviceNow(
      cropBoard({
        water,
        latest: { ph: { value: 8, day: today, at: null } },
      }),
      POND,
      today,
    );
    expect(advice.map(({ measure }) => measure)).toEqual(["swing"]);
    expect(advice[0].title).toBe("pH trong ngày chênh 1,5 (7,1 lên 8,6)");
  });
});
