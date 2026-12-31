import { formatKg, roundKg, sumKg } from "@/lib/fish/kg";
import type { Basket, ScaleCheck, TareSample } from "@/lib/fish/types";

/** What is worth a second look while weighing (FR-W05, FR-W08). Nothing here is refused. */

const RECENT = 20;
const SAME_WITHIN_MS = 2500;
/** Two people do not lift this much in one basket: the comma was forgotten. */
const TOO_HEAVY = 100;

/** Why one more tap is asked for before a weight is kept; null for an ordinary one. */
export function oddWeight(
  kg: number,
  /** The baskets of the lot in the order they were weighed. */
  baskets: Basket[],
  now: number,
): string | null {
  const last = baskets.at(-1);
  if (last && last.kg === kg && now - last.weighed_at < SAME_WITHIN_MS) {
    return `Vừa ghi ${formatKg(kg)} kg xong. Có thêm một rổ nữa cũng ${formatKg(kg)} kg?`;
  }
  const recent = baskets
    .slice(-RECENT)
    .map((basket) => basket.kg)
    .sort((a, b) => a - b);
  if (recent.length === 0) {
    return kg > TOO_HEAVY
      ? `${formatKg(kg)} kg là rất nặng cho một rổ. Có thiếu dấu phẩy không?`
      : null;
  }
  const usual = recent[Math.floor(recent.length / 2)];
  // After a few baskets only a forgotten or extra comma is told apart from a real difference.
  const few = recent.length < 5;
  if (kg > usual * (few ? 5 : 2.5)) {
    return `${formatKg(kg)} kg nặng hơn hẳn các rổ trước (khoảng ${formatKg(usual)} kg).`;
  }
  if (kg < usual / (few ? 8 : 4)) {
    return `${formatKg(kg)} kg nhẹ hơn hẳn các rổ trước (khoảng ${formatKg(usual)} kg).`;
  }
  return null;
}

/** Kilos of one empty basket, over all the times that some were weighed. */
export function tareOf(samples: TareSample[]): number {
  const baskets = samples.reduce((sum, sample) => sum + sample.baskets, 0);
  return baskets > 0
    ? roundKg(sumKg(samples.map((sample) => sample.kg)) / baskets)
    : 0;
}

/**
 * Baskets that changed since the first time they were weighed empty: a lighter set halfway
 * through the night makes the fish weigh less than it does.
 */
export function tareWarning(samples: TareSample[]): string | null {
  if (samples.length < 2) return null;
  const first = samples[0].kg / samples[0].baskets;
  const last = samples.at(-1)!.kg / samples.at(-1)!.baskets;
  if (Math.abs(last - first) < Math.max(0.1, first * 0.1)) return null;
  return `Rổ lần cuối ${last > first ? "nặng" : "nhẹ"} hơn lần đầu ${formatKg(roundKg(Math.abs(last - first)))} kg mỗi rổ: có thể đã đổi rổ. Hãy trừ bì riêng cho phần cân sau.`;
}

/** How far the trader's scale is off: −0.015 shows 1.5% too little. */
export function scaleError(checks: ScaleCheck[]): number | null {
  const real = sumKg(checks.map((check) => check.real));
  if (real === 0) return null;
  return sumKg(checks.map((check) => check.shown)) / real - 1;
}
