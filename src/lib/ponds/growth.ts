import { addDays } from "@/lib/finance/range";

/**
 * How a fish grows (FR-N07). The cube root of its weight goes up by about the same every
 * day, from the young fish to the market size, so one number describes its growth: the
 * weighings of a pond give that number, and the same number says when it is large enough.
 */

/** From 2 g to half a kilo in seven months, as the extension service expects of a pond. */
export const USUAL_RATE = 0.0318;
/** Faster than any pond: a slip in a weighing. */
const FASTEST_RATE = 0.08;
/** Two weighings that are closer together say more about the scale than about the fish. */
const MIN_GAP = 7;

export type Point = { day: string; grams: number };

/** Days from one date to a later one: 0 for the same day. */
export const daysFrom = (from: string, to: string): number =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

export const sizeAfter = (grams: number, rate: number, days: number): number =>
  (Math.cbrt(grams) + rate * days) ** 3;

/** Growth between two weighings; below zero when the later fish were smaller. */
export const rateBetween = (a: Point, b: Point): number =>
  (Math.cbrt(b.grams) - Math.cbrt(a.grams)) / daysFrom(a.day, b.day);

/**
 * How fast the fish grow now: from the last weighing back to the one at least a week
 * before. Null while only the size of the young fish is known.
 */
export function growthRate(points: Point[]): number | null {
  const last = points.at(-1);
  if (!last) return null;
  const before = points.findLast(
    ({ day }) => daysFrom(day, last.day) >= MIN_GAP,
  );
  return before
    ? Math.min(FASTEST_RATE, Math.max(0, rateBetween(before, last)))
    : null;
}

/** The size on any day: between two weighings on the way from one to the other. */
export function sizeOn(points: Point[], rate: number, day: string): number {
  const after = points.findIndex((point) => point.day > day);
  if (after === 0) return points[0].grams;
  if (after < 0) {
    const last = points.at(-1)!;
    return sizeAfter(last.grams, rate, daysFrom(last.day, day));
  }
  const [a, b] = [points[after - 1], points[after]];
  return sizeAfter(a.grams, rateBetween(a, b), daysFrom(a.day, day));
}

/** The first day on which the fish are `target` grams; null if they do not grow. */
export function dayOfSize(
  now: Point,
  rate: number,
  target: number,
): string | null {
  if (now.grams >= target) return now.day;
  if (rate <= 0) return null;
  const days = Math.ceil((Math.cbrt(target) - Math.cbrt(now.grams)) / rate);
  // Further away than any crop: the fish hardly grow.
  return days > 500 ? null : addDays(now.day, days);
}
