import { byTime } from "@/lib/fish/boxes";
import { roundKg, sumKg } from "@/lib/fish/kg";
import type { Basket } from "@/lib/fish/types";

/** The night in figures: how fast it went, and how heavy the baskets were (FR-W09). */

/** Longer than this without a basket is a pause, not slow weighing. */
const PAUSE_MS = 10 * 60_000;

const day = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const clock = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "19:31" at the resort. */
export const timeText = (ms: number): string => clock.format(ms);
export const dayOf = (ms: number): string => day.format(ms);

export function factsOf(all: Basket[]) {
  const baskets = all.filter((basket) => !basket.deleted_at).sort(byTime);
  if (baskets.length === 0) return null;
  const weights = baskets.map((basket) => basket.kg);
  let worked = 0;
  for (let i = 1; i < baskets.length; i++) {
    const gap = baskets[i].weighed_at - baskets[i - 1].weighed_at;
    if (gap < PAUSE_MS) worked += gap;
  }
  const kg = sumKg(weights);
  return {
    from: baskets[0].weighed_at,
    to: baskets.at(-1)!.weighed_at,
    /** Minutes of weighing, without the pauses. */
    minutes: Math.round(worked / 60_000),
    perHour: worked > 0 ? Math.round((baskets.length / worked) * 3_600_000) : 0,
    average: roundKg(kg / baskets.length),
    lightest: Math.min(...weights),
    heaviest: Math.max(...weights),
    days: daysOf(baskets),
  };
}

/** Kilos of each calendar day: a night of weighing often goes past midnight. */
function daysOf(baskets: Basket[]) {
  const days = new Map<string, number[]>();
  for (const basket of baskets) {
    const date = dayOf(basket.weighed_at);
    days.set(date, [...(days.get(date) ?? []), basket.kg]);
  }
  return [...days].map(([date, weights]) => ({
    date,
    count: weights.length,
    kg: sumKg(weights),
  }));
}

/** How many baskets weighed how much, in at most 12 steps of whole kilos. */
export function histogram(all: Basket[]) {
  const weights = all.filter((b) => !b.deleted_at).map((b) => b.kg);
  if (weights.length === 0) return [];
  const low = Math.floor(Math.min(...weights));
  const high = Math.floor(Math.max(...weights));
  const step = Math.max(1, Math.ceil((high - low + 1) / 12));
  const from = Math.floor(low / step) * step;
  const bars = Array.from(
    { length: Math.floor((high - from) / step) + 1 },
    (_, i) => ({ from: from + i * step, to: from + (i + 1) * step, count: 0 }),
  );
  for (const kg of weights) bars[Math.floor((kg - from) / step)].count += 1;
  return bars;
}
