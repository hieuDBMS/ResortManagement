import type { BoxView } from "@/lib/fish/boxes";
import { formatKg, roundKg, sumKg } from "@/lib/fish/kg";
import type { Basket } from "@/lib/fish/types";

/**
 * Our figures beside those in the trader's book (FR-W07): how far apart they are, and the
 * basket that would explain it, so that nobody has to read two books from the start.
 */

export type Difference = {
  /** Ours minus the trader's; null where the trader's figure is not written down. */
  count: number | null;
  kg: number | null;
  /** Where to look first; null when both agree or nothing stands out. */
  hint: string | null;
};

const swapped = (kg: number) => {
  if (!Number.isInteger(kg) || kg < 10 || kg > 99) return null;
  const other = Number(String(kg).split("").reverse().join(""));
  return other === kg ? null : other;
};

const place = (baskets: Basket[], basket: Basket) =>
  `rổ ${baskets.indexOf(basket) + 1}`;

export function compareBox({
  baskets,
  kg,
  trader_baskets,
  trader_kg,
}: Pick<
  BoxView,
  "baskets" | "kg" | "trader_baskets" | "trader_kg"
>): Difference {
  const count =
    trader_baskets === null ? null : baskets.length - trader_baskets;
  const gap = trader_kg === null ? null : roundKg(kg - trader_kg);
  return { count, kg: gap, hint: hintOf(baskets, count, gap) };
}

function hintOf(
  baskets: Basket[],
  count: number | null,
  gap: number | null,
): string | null {
  if (!gap) {
    return count
      ? "Số kg khớp mà số rổ lệch: có thể một bên gộp hai rổ thành một."
      : null;
  }
  if (count === 1 && gap > 0) {
    const same = baskets.filter((basket) => basket.kg === gap);
    if (same.length > 0) {
      const which = same.slice(0, 3).map((b) => place(baskets, b));
      return `Lái có thể sót một rổ ${formatKg(gap)} kg: xem ${which.join(", ")}.`;
    }
  }
  if (count === -1 && gap < 0) {
    return `Mình có thể sót một rổ ${formatKg(-gap)} kg.`;
  }
  if (count === 0 || count === null) {
    const turned = baskets.find((basket) => {
      const other = swapped(basket.kg);
      return other !== null && basket.kg - other === gap;
    });
    if (turned) {
      return `Có thể ghi ngược số ở ${place(baskets, turned)}: ${formatKg(turned.kg)} hay ${swapped(turned.kg)} kg?`;
    }
  }
  return "Đọc tổng từng cột 5 rổ để tìm chỗ lệch.";
}

/** All boxes together, once the trader's figure of each one is there. */
export function compareLot(views: BoxView[]) {
  const filled = views.filter((box) => box.trader_kg !== null);
  const counted = views.filter((box) => box.trader_baskets !== null);
  return {
    boxes: filled.length,
    complete: views.length > 0 && filled.length === views.length,
    /** Ours minus the trader's, over the boxes that were compared. */
    kg: roundKg(
      sumKg(filled.map((box) => box.kg)) -
        sumKg(filled.map((box) => box.trader_kg ?? 0)),
    ),
    count: counted.reduce(
      (sum, box) => sum + box.baskets.length - (box.trader_baskets ?? 0),
      0,
    ),
  };
}
