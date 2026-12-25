import type { Labelled } from "@/lib/domain";
import { moneyOf } from "@/lib/fish/money";
import type { Lot, LotSummary, Pricing } from "@/lib/fish/types";

/** Where a lot stands: a trader at the pond, weights settled, money written down. */
export function lotStatus(
  lot: Pick<Lot, "closed_at" | "deleted_at" | "income">,
): Labelled {
  if (lot.deleted_at) return { label: "Đã xóa", tone: "neutral" };
  if (lot.income) return { label: "Đã ghi thu", tone: "good" };
  if (lot.closed_at) return { label: "Đã chốt", tone: "info" };
  return { label: "Đang cân", tone: "warning" };
}

/** The money of a lot in the list, where only the totals of its boxes are known. */
export const summaryMoney = (lot: LotSummary) =>
  moneyOf(
    lot,
    lot.boxes.map(({ grade, price, baskets, kg }) => ({
      grade,
      price,
      count: baskets,
      kg,
    })),
  );

/**
 * How a new lot starts: as the last one was sold, without what was only true of that one.
 * The trader is left empty: a wrong name is worse than none.
 */
export function startOf(last: Lot | undefined): Partial<Lot> {
  if (!last) return {};
  const { mode, grades } = last.pricing;
  const pricing: Pricing =
    mode === "grade"
      ? { mode, grades }
      : { mode: "grade", grades: [{ ...grades[0], pct: null, kg: null }] };
  return {
    pricing,
    box_rule: last.box_rule,
    box_size: last.box_size,
    tare_kg: last.tare_kg,
    shrink_pct: last.shrink_pct,
  };
}
