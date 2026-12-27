import { formatKg, roundKg, sumKg } from "@/lib/fish/kg";
import type { Grade, Lot, Pricing } from "@/lib/fish/types";
import type { LineItem } from "@/lib/finance/items";

/**
 * What a lot comes to (FR-W06). Traders settle in whole kilos and drop the fraction, unless
 * the lot says otherwise; the money then follows from the figures on the slip with a pocket
 * calculator.
 */

/** What is needed of a box: its totals, from the baskets or from the list of lots. */
export type Weighed = {
  grade: string;
  price: number | null;
  count: number;
  kg: number;
};

export type MoneyLine = {
  key: string;
  name: string;
  kg: number;
  /** Null while there is no price, and for a lump sum. */
  price: number | null;
  amount: number | null;
};

export type Money = {
  count: number;
  gross: number;
  /** Kilos taken off for the baskets, and for water and loss. */
  tare: number;
  shrink: number;
  net: number;
  /** Kilos that the money is for: `net` without the fraction that is dropped. */
  paid: number;
  lines: MoneyLine[];
  /** VND; null while a price is missing, never 0 for "nobody knows". */
  total: number | null;
  /** What one kilo that is paid for brings. */
  average: number | null;
  /** Still to be paid after the advance. */
  left: number | null;
  profit: number | null;
};

type Terms = Pick<
  Lot,
  "pricing" | "tare_kg" | "shrink_pct" | "advance" | "cost"
>;

/** Kilos that are paid for, out of what the scale showed. */
function deduct(kg: number, count: number, { tare_kg, shrink_pct }: Terms) {
  const tare = Math.min(kg, roundKg(count * tare_kg));
  const shrink = roundKg(((kg - tare) * shrink_pct) / 100);
  return { tare, shrink, net: roundKg(kg - tare - shrink) };
}

const amountOf = (kg: number, price: number | null) =>
  price === null ? null : Math.round(kg * price);

/** Kilos as they are settled. */
const settled = (kg: number, { exact }: Pricing) =>
  exact ? kg : Math.floor(kg);

/**
 * The first grade is what the others leave. A started kilo of a lower grade counts as a
 * whole one, so that the fraction is dropped from the dearer fish.
 */
function byShare(pricing: Pricing, net: number): MoneyLine[] {
  const [main, ...rest] = pricing.grades;
  const all = settled(net, pricing);
  let left = all;
  const lines = rest.map((grade) => {
    const share = roundKg((all * (grade.pct ?? 0)) / 100);
    const wanted =
      pricing.mode === "split"
        ? (grade.kg ?? 0)
        : pricing.exact
          ? share
          : Math.ceil(share);
    const kg = Math.min(left, wanted);
    left = roundKg(left - kg);
    return lineOf(grade, kg);
  });
  return [lineOf(main, settled(left, pricing)), ...lines];
}

const lineOf = (grade: Grade, kg: number, price = grade.price): MoneyLine => ({
  key: `${grade.id}:${price ?? ""}`,
  name: grade.name,
  kg,
  price,
  amount: amountOf(kg, price),
});

/** One line for each grade, and one more for boxes with a price of their own. */
function byGrade(terms: Terms, boxes: Weighed[]): MoneyLine[] {
  const { grades } = terms.pricing;
  const groups = new Map<
    string,
    { grade: Grade; price: number | null; kg: number[]; count: number }
  >();
  for (const box of boxes) {
    const grade = grades.find((g) => g.id === box.grade) ?? grades[0];
    const price = box.price ?? grade.price;
    const key = `${grade.id}:${price ?? ""}`;
    const group = groups.get(key) ?? { grade, price, kg: [], count: 0 };
    group.kg.push(box.kg);
    group.count += box.count;
    groups.set(key, group);
  }
  return [...groups.values()]
    .map(({ grade, price, kg, count }) => ({
      place: grades.indexOf(grade),
      line: lineOf(
        grade,
        settled(deduct(sumKg(kg), count, terms).net, terms.pricing),
        price,
      ),
    }))
    .sort((a, b) => a.place - b.place)
    .map(({ line }) => line);
}

export function moneyOf(terms: Terms, boxes: Weighed[]): Money {
  const { pricing } = terms;
  const count = boxes.reduce((sum, box) => sum + box.count, 0);
  const gross = sumKg(boxes.map((box) => box.kg));

  let lines: MoneyLine[];
  const { tare, ...rest } = deduct(gross, count, terms);
  let { shrink, net } = rest;
  if (count === 0) {
    lines = [];
  } else if (pricing.mode === "lump") {
    const amount = pricing.lump ?? null;
    lines = [
      { key: "lump", name: "Bán mão cả đợt", kg: net, price: null, amount },
    ];
  } else if (pricing.mode === "grade") {
    lines = byGrade(terms, boxes);
    if (pricing.exact) {
      // Rounded line by line: the total is what the lines add up to.
      net = sumKg(lines.map((line) => line.kg));
      shrink = roundKg(gross - tare - net);
    }
  } else {
    lines = byShare(pricing, net);
  }

  const paid = sumKg(lines.map((line) => line.kg));
  const known =
    lines.length > 0 && lines.every((l) => l.kg === 0 || l.amount !== null);
  const total = known
    ? lines.reduce((sum, line) => sum + (line.amount ?? 0), 0)
    : null;
  return {
    count,
    gross,
    tare,
    shrink,
    net,
    paid,
    lines: lines.filter((line) => line.kg > 0),
    total,
    average: total !== null && paid > 0 ? total / paid : null,
    left: total === null ? null : total - terms.advance,
    profit: total === null || terms.cost === 0 ? null : total - terms.cost,
  };
}

/** The lines as items of an income (FR-F25); a lump sum is one item. */
export const incomeItems = ({ lines }: Money): LineItem[] =>
  lines.flatMap(({ name, kg, price, amount }) =>
    amount === null
      ? []
      : price === null
        ? [{ name: "Cá bán mão", quantity: 1, unit: "đợt", unit_price: amount }]
        : [{ name, quantity: kg, unit: "kg", unit_price: price }],
  );

/** "950 kg − 9,5 kg hao (1%) = 940,5 kg, tính 940 kg", or nothing when all of it is paid. */
export function deductionText(
  { gross, tare, shrink, net, paid }: Money,
  { shrink_pct }: Pick<Lot, "shrink_pct">,
): string | null {
  if (paid === gross) return null;
  const text = [
    `${formatKg(gross)} kg`,
    tare > 0 ? `− ${formatKg(tare)} kg rổ` : "",
    shrink > 0 ? `− ${formatKg(shrink)} kg hao (${formatKg(shrink_pct)}%)` : "",
    net < gross ? `= ${formatKg(net)} kg` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return paid === net ? text : `${text}, tính ${formatKg(paid)} kg`;
}

/** Two figures that people would call the same sum, whatever odd amount was dropped. */
const NEAR = 0.01;

/** An income written down by hand that looks like the money of a lot (FR-W11). */
export function likelyIncome<T extends { amount: number; taken: boolean }>(
  incomes: T[],
  total: number | null,
): T | undefined {
  if (!total) return undefined;
  const off = ({ amount }: T) => Math.abs(amount - total);
  return incomes
    .filter((income) => !income.taken && off(income) <= total * NEAR)
    .sort((a, b) => off(a) - off(b))[0];
}

/** The most that the database takes: of a price, of a sum, and of kilos. */
export const MAX_PRICE = 100_000_000;
export const MAX_SUM = 1_000_000_000_000;
export const MAX_WEIGHT = 1_000_000;

/** A figure that is still being typed never goes over what can be saved. */
export const upTo = <T extends number | null>(max: number, value: T): T =>
  (value === null ? value : Math.min(max, value)) as T;

/** Prices are thousands: 45 typed for a kilo of fish is 45.000. */
export const fullPrice = (typed: number): number =>
  typed > 0 && typed < 1000 ? typed * 1000 : typed;
