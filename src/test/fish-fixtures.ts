import { boxViews, type Book } from "@/lib/fish/boxes";
import { emptyLot, type Basket, type Box, type Lot } from "@/lib/fish/types";

/** Made-up lots for the tests of the weighing book. */

/** 18:00 at the resort on an ordinary day. */
export const EVENING = Date.UTC(2026, 10, 3, 11, 0, 0);

export const box = (id: string, position: number, patch: Partial<Box> = {}) =>
  ({
    id,
    position,
    grade: "a",
    price: null,
    trader_baskets: null,
    trader_kg: null,
    ...patch,
  }) satisfies Box;

/** Baskets of a box, one every 20 seconds. Ids are "<box>1", "<box>2"... */
export const baskets = (
  boxId: string,
  weights: number[],
  from = EVENING,
): Basket[] =>
  weights.map((kg, index) => ({
    id: `${boxId}${index + 1}`,
    box_id: boxId,
    kg,
    weighed_at: from + index * 20_000,
    changed_ms: from + index * 20_000,
  }));

export function book(
  boxes: Box[],
  rows: Basket[],
  lot: Partial<Lot> = {},
): Book & { baskets: Basket[] } {
  return {
    lot: {
      ...emptyLot("lot", "2026-11-03"),
      box_rule: "kg",
      box_size: 100,
      ...lot,
    },
    boxes,
    baskets: rows,
    views: boxViews(boxes, rows),
  };
}
