import type { Labelled } from "@/lib/domain";
import { addDays } from "@/lib/finance/range";
import {
  feedCut,
  feedPercent,
  pelletOf,
  roundFeed,
  type FeedCut,
} from "@/lib/ponds/feeding";
import {
  dayOfSize,
  daysFrom,
  growthRate,
  sizeAfter,
  sizeOn,
  USUAL_RATE,
  type Point,
} from "@/lib/ponds/growth";
import type { CropBoard, EntryKind, LotSale, Pond } from "@/lib/ponds/types";

/**
 * Where a crop stands (FR-N06, FR-N07, FR-N10): worked out from its log every time, and
 * stored nowhere. How many fish live and how large they are between two weighings are
 * estimates, and the screens say so.
 */

export type Stage = "preparing" | "growing" | "ended";

/** Most of the fish that die do so in the first month. */
const LOSS_DAYS = 30;

/** What the log can cost money for, in the order of the summary. */
export const COST_KINDS = [
  "feed",
  "medicine",
  "treatment",
  "prepare",
  "cost",
] as const satisfies readonly EntryKind[];

export type Sale = {
  id: string;
  day: string;
  kg: number;
  /** Null while nobody said at what price. */
  money: number | null;
  lot: LotSale | null;
};

export type CropState = {
  stage: Stage;
  /** 1 on the day the young fish came; 0 before. */
  day: number;
  /** Stocked, less what died. An estimate, less what was sold. */
  alive: number;
  dead: number;
  /** Fish for each square metre at the start. */
  density: number;
  /** Null before the fish are in the pond. */
  grams: number | null;
  /** The last weighing; null while only the size of the young fish is known. */
  weighed: Point | null;
  /** Grams a day now. */
  gain: number;
  /** Growth is that of this pond, not of ponds in general. */
  measured: boolean;
  /** Well behind what a pond usually does by this day. */
  slow: boolean;
  /** Kilos in the pond. */
  kg: number;
  /** Kilos for each square metre. */
  load: number;
  feed: {
    kg: number;
    today: number;
    /** Null when there is nothing to feed. */
    advice: {
      kg: number;
      percent: number;
      cut: FeedCut | null;
      meals: number;
      protein: string;
      millimetres: string;
    } | null;
  };
  /** Kilos of feed for a kilo of fish. */
  fcr: number | null;
  sales: Sale[];
  sold: { kg: number; money: number; unpriced: number };
  cost: {
    total: number;
    seed: number | null;
    kinds: Partial<Record<EntryKind, number>>;
    /** Entries without a price: the total is too low by them. */
    unpriced: number;
    /**
     * For each kilo of fish, in the pond and sold. Null until the fish have half their size:
     * before that nearly everything is spent and hardly anything has grown.
     */
    perKg: number | null;
  };
  /** Sold, less what was spent. */
  result: number;
  /** At least half the size to sell at: what a sale brings begins to mean something. */
  nearSize: boolean;
  /** Days that a medicine still keeps the fish from being sold. */
  withdrawal: { item: string; until: string } | null;
};

const total = (board: CropBoard, kind: EntryKind) => board.totals[kind];

/** Weighings as sizes, after the size at which the fish were stocked. */
export function pointsOf({ crop, samples }: CropBoard): Point[] {
  if (!crop.stocked_on || !crop.stocked_grams) return [];
  const byDay = new Map<string, { fish: number; kg: number }>();
  for (const { day, fish, kg } of samples) {
    const before = byDay.get(day) ?? { fish: 0, kg: 0 };
    byDay.set(day, { fish: before.fish + fish, kg: before.kg + kg });
  }
  const points = [...byDay]
    .filter(([day]) => day > crop.stocked_on!)
    .map(([day, { fish, kg }]) => ({ day, grams: (kg * 1000) / fish }));
  return [{ day: crop.stocked_on, grams: crop.stocked_grams }, ...points];
}

export function salesOf(board: CropBoard, lots: LotSale[]): Sale[] {
  return board.harvests.flatMap((harvest): Sale[] => {
    if (harvest.lot_id) {
      const lot = lots.find(({ id }) => id === harvest.lot_id);
      return lot
        ? [{ id: harvest.id, day: lot.day, kg: lot.kg, money: lot.money, lot }]
        : [];
    }
    const kg = harvest.kg ?? 0;
    return [
      {
        id: harvest.id,
        day: harvest.day,
        kg,
        money: harvest.price === null ? null : Math.round(kg * harvest.price),
        lot: null,
      },
    ];
  });
}

export function cropState(
  board: CropBoard,
  pond: Pond,
  today: string,
  lots: LotSale[] = [],
): CropState {
  const { crop } = board;
  const stage: Stage = crop.ended_on
    ? "ended"
    : crop.stocked_on && crop.stocked_on <= today
      ? "growing"
      : "preparing";
  const now = crop.ended_on ?? today;
  const day =
    crop.stocked_on && crop.stocked_on <= now
      ? daysFrom(crop.stocked_on, now) + 1
      : 0;

  const points = pointsOf(board);
  const own = growthRate(points);
  const rate = own ?? USUAL_RATE;
  const inWater = day > 0 && points.length > 0;
  const grams = inWater ? sizeOn(points, rate, now) : null;
  const weighed = points.length > 1 ? points.at(-1)! : null;

  const sales = salesOf(board, lots);
  const soldKg = sales.reduce((sum, { kg }) => sum + kg, 0);
  const soldFish = inWater
    ? sales.reduce(
        (sum, sale) => sum + (sale.kg * 1000) / sizeOn(points, rate, sale.day),
        0,
      )
    : 0;

  const stocked = crop.stocked_count ?? 0;
  const dead = total(board, "loss")?.fish ?? 0;
  const expectedLoss =
    stocked * (1 - crop.survival_pct / 100) * Math.min(1, day / LOSS_DAYS);
  // Dead fish that were counted are certain, the others never came up.
  const alive =
    stage === "growing"
      ? Math.max(
          0,
          Math.round(stocked - Math.max(dead, expectedLoss) - soldFish),
        )
      : 0;
  const kg = grams === null ? 0 : (alive * grams) / 1000;

  const feedKg = total(board, "feed")?.kg ?? 0;
  const stockedKg = (stocked * (crop.stocked_grams ?? 0)) / 1000;
  const grown = kg + soldKg - stockedKg;
  const known = weighed !== null || (stage === "ended" && soldKg > 0);

  const percent = grams === null ? 0 : feedPercent(grams);
  const cut = feedCut(board, today);
  const full = (kg * percent) / 100;

  const kinds: CropState["cost"]["kinds"] = {};
  let spent = crop.seed_cost ?? 0;
  let unpriced = 0;
  for (const kind of COST_KINDS) {
    const { money = 0, unpriced: open = 0 } = total(board, kind) ?? {};
    if (money > 0) kinds[kind] = money;
    spent += money;
    unpriced += open;
  }
  const allKg = kg + soldKg;
  const soldMoney = sales.reduce((sum, { money }) => sum + (money ?? 0), 0);

  const nearSize = grams !== null && grams >= crop.target_grams / 2;

  const withdrawal = board.care
    .filter((care) => care.withdrawal_days)
    .map(({ item, day: given, withdrawal_days }) => ({
      item: item ?? "Thuốc",
      until: addDays(given, withdrawal_days!),
    }))
    .filter(({ until }) => until > today)
    .sort((a, b) => b.until.localeCompare(a.until))[0];

  return {
    stage,
    day,
    alive,
    dead,
    density: stocked / pond.area_m2,
    grams,
    weighed,
    gain: grams === null ? 0 : sizeAfter(grams, rate, 1) - grams,
    measured: own !== null,
    slow:
      weighed !== null &&
      day >= 30 &&
      weighed.grams <
        0.75 *
          sizeAfter(
            points[0].grams,
            USUAL_RATE,
            daysFrom(points[0].day, weighed.day),
          ),
    kg,
    load: kg / pond.area_m2,
    feed: {
      kg: feedKg,
      today: board.days.find((row) => row.day === today)?.feed ?? 0,
      advice:
        stage === "growing" && kg > 0
          ? {
              kg: roundFeed(full * (cut?.share ?? 1)),
              percent,
              cut,
              ...pelletOf(grams!),
            }
          : null,
    },
    fcr: known && feedKg > 0 && grown > 0 ? feedKg / grown : null,
    sales,
    sold: {
      kg: soldKg,
      money: soldMoney,
      unpriced: sales.filter(({ money }) => money === null).length,
    },
    cost: {
      total: spent,
      seed: crop.seed_cost,
      kinds,
      unpriced,
      perKg:
        spent > 0 && allKg > 0 && (nearSize || stage === "ended")
          ? Math.round(spent / allKg)
          : null,
    },
    result: soldMoney - spent,
    nearSize,
    withdrawal: withdrawal ?? null,
  };
}

export type Outlook = {
  /** Selling all of it today. Money is null without a price to expect. */
  now: { kg: number; money: number | null; result: number | null };
  /** Selling at the size that was chosen; null when it is reached or never will be. */
  target: {
    day: string;
    days: number;
    kg: number;
    /** Kilos of feed until then. */
    feed: number;
    money: number | null;
    result: number | null;
    /** Kilos for each square metre by then. */
    load: number;
  } | null;
  reached: boolean;
  /** The first day on which they have the size and no medicine keeps them back. */
  sellOn: string | null;
  /** What one more day brings: fish that is worth more than its feed, or less. */
  nextDay: { kg: number; feed: number; money: number | null };
};

/** What selling now or later comes to (FR-N07, FR-N09). */
export function outlookOf(
  board: CropBoard,
  state: CropState,
  pond: Pond,
  today: string,
): Outlook | null {
  if (state.stage !== "growing" || state.grams === null) return null;
  const { target_grams, sale_price } = board.crop;
  const rate = growthRate(pointsOf(board)) ?? USUAL_RATE;
  const feedTotal = board.totals.feed;
  // The price of a kilo of feed, once every meal has one.
  const feedPrice =
    feedTotal && feedTotal.unpriced === 0 && feedTotal.kg > 0
      ? feedTotal.money / feedTotal.kg
      : null;
  const worth = (kg: number) =>
    sale_price === null ? null : Math.round(kg * sale_price);
  const less = (money: number | null, cost: number | null) =>
    money === null || cost === null ? null : Math.round(money - cost);

  const kgAt = (days: number) =>
    (state.alive * sizeAfter(state.grams!, rate, days)) / 1000;
  const feedOn = (days: number) =>
    (kgAt(days) * feedPercent(sizeAfter(state.grams!, rate, days))) / 100;

  const reached = state.grams >= target_grams;
  const day = dayOfSize({ day: today, grams: state.grams }, rate, target_grams);
  let target: Outlook["target"] = null;
  if (!reached && day) {
    const days = daysFrom(today, day);
    let feed = 0;
    for (let i = 0; i < days; i++) feed += feedOn(i);
    const kg = kgAt(days);
    const money = worth(kg);
    target = {
      day,
      days,
      kg,
      feed,
      money,
      result:
        feedPrice === null
          ? null
          : less(money, state.cost.total - state.sold.money + feed * feedPrice),
      load: kg / pond.area_m2,
    };
  }
  const more = kgAt(1) - state.kg;
  const sized = reached ? today : day;
  const free = state.withdrawal?.until ?? today;
  return {
    now: {
      kg: state.kg,
      money: worth(state.kg),
      result: less(worth(state.kg), state.cost.total - state.sold.money),
    },
    target,
    reached,
    sellOn: sized && (free > sized ? free : sized),
    nextDay: {
      kg: more,
      feed: feedOn(0),
      money:
        sale_price === null || feedPrice === null
          ? null
          : Math.round(more * sale_price - feedOn(0) * feedPrice),
    },
  };
}

/** "Ao 1 · thả 10/01/2027": how a crop is called where several are listed. */
export const STAGE_NAMES: Record<Stage, string> = {
  preparing: "Đang cải tạo",
  growing: "Đang nuôi",
  ended: "Đã kết thúc",
};

/** What a kilo of fish took in feed: about 1.5 is usual in a pond with pellets. */
export function fcrLevel(fcr: number): Labelled {
  if (fcr <= 1.6) return { label: "Tốt", tone: "good" };
  return fcr <= 2
    ? { label: "Hơi cao", tone: "warning" }
    : { label: "Cao, đang tốn thức ăn", tone: "critical" };
}
