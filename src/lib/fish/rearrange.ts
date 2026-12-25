import {
  byTime,
  isFull,
  NEW_BOX,
  type Book,
  type BoxView,
} from "@/lib/fish/boxes";
import { sumKg } from "@/lib/fish/kg";
import type {
  Basket,
  Box,
  BoxPatch,
  Changes,
  Lot,
  LotPatch,
} from "@/lib/fish/types";

/**
 * Putting baskets into other boxes after they were weighed (FR-W04): one basket, a whole
 * box, or all of a lot whose boxes were not kept. Each gives changes to apply together;
 * the numbers of the boxes follow by themselves. `undoOf` gives the way back.
 */

/** A changed basket. Later than the version on screen, even when the clock is behind. */
export const changed = (
  basket: Basket,
  patch: Partial<Basket>,
  now: number,
): Basket => ({
  ...basket,
  ...patch,
  changed_ms: Math.max(now, basket.changed_ms + 1),
});

/** Remembers what was typed first. */
export const corrected = (basket: Basket, kg: number, now: number): Basket =>
  changed(basket, { kg, first_kg: basket.first_kg ?? basket.kg }, now);

const add = (a: number | null, b: number | null) =>
  a === null && b === null ? null : sumKg([a ?? 0, b ?? 0]);

/** All baskets of one box into another, with what the trader wrote down for both. */
export function mergeBoxes(from: BoxView, into: BoxView, now: number): Changes {
  const boxes: Record<string, BoxPatch> = {};
  if (from.trader_baskets !== null || from.trader_kg !== null) {
    boxes[into.id] = {
      trader_baskets: add(into.trader_baskets, from.trader_baskets),
      trader_kg: add(into.trader_kg, from.trader_kg),
    };
    boxes[from.id] = { trader_baskets: null, trader_kg: null };
  }
  return {
    boxes,
    baskets: from.baskets.map((b) => changed(b, { box_id: into.id }, now)),
  };
}

const nextOf = (views: BoxView[], box: BoxView) =>
  views.find((other) => other.position > box.position);

/** A new box right behind this one starts with the given basket. */
export function cutBox(
  { views }: Pick<Book, "views">,
  box: BoxView,
  basketId: string,
  newId: string,
  now: number,
): Changes {
  const from = box.baskets.findIndex((basket) => basket.id === basketId);
  if (from <= 0) return {};
  const next = nextOf(views, box);
  return {
    boxes: {
      [newId]: {
        position: next ? (box.position + next.position) / 2 : box.position + 1,
        grade: box.grade,
        price: box.price,
      },
    },
    baskets: box.baskets
      .slice(from)
      .map((basket) => changed(basket, { box_id: newId }, now)),
  };
}

// ------------------------------------------------------------------ Splitting again

export type SplitRule =
  | { by: "kg" | "baskets"; size: number }
  /** A box ends where nobody weighed for so many minutes. */
  | { by: "pause"; minutes: number };

export function splitBaskets(baskets: Basket[], rule: SplitRule): Basket[][] {
  const groups: Basket[][] = [];
  let group: Basket[] = [];
  const close = () => {
    if (group.length > 0) groups.push(group);
    group = [];
  };
  for (const basket of [...baskets].sort(byTime)) {
    if (rule.by === "pause") {
      const last = group.at(-1)?.weighed_at ?? basket.weighed_at;
      if (basket.weighed_at - last > rule.minutes * 60_000) close();
      group.push(basket);
      continue;
    }
    group.push(basket);
    const content = {
      kg: sumKg(group.map(({ kg }) => kg)),
      count: group.length,
    };
    if (isFull({ box_rule: rule.by, box_size: rule.size }, content)) close();
  }
  close();
  return groups;
}

/** What a split would give, in the order of the boxes to be. */
export type SplitGroup = { grade: string; baskets: Basket[] };

/** `scope` is a box, or "all": then the boxes of each grade are poured together first. */
export function splitGroups(
  views: BoxView[],
  scope: string,
  rule: SplitRule,
): SplitGroup[] {
  const chosen = views.filter((box) => scope === "all" || box.id === scope);
  const grades = [...new Set(chosen.map((box) => box.grade))];
  return grades
    .flatMap((grade) =>
      splitBaskets(
        chosen
          .filter((box) => box.grade === grade)
          .flatMap((box) => box.baskets),
        rule,
      ).map((baskets) => ({ grade, baskets })),
    )
    .sort((a, b) => byTime(a.baskets[0], b.baskets[0]));
}

/** Splits a box, or all of a lot, by a rule instead of by what was tapped at the pond. */
export function splitBoxes(
  { views }: Pick<Book, "views">,
  scope: string,
  rule: SplitRule,
  newId: () => string,
  now: number,
): Changes {
  const groups = splitGroups(views, scope, rule);
  const chosen = views.filter((box) => scope === "all" || box.id === scope);
  const free = [...chosen];
  const [first] = chosen;
  if (!first) return {};

  // One box: the new ones share the room before the next box. All: 1, 2, 3...
  const next = scope === "all" ? undefined : nextOf(views, first);
  const start = scope === "all" ? 1 : first.position;
  const step = next ? (next.position - first.position) / groups.length : 1;

  const boxes: Record<string, BoxPatch> = {};
  const baskets: Basket[] = [];
  groups.forEach((group, index) => {
    const position = start + index * step;
    const reused = free.findIndex((box) => box.grade === group.grade);
    const [box] = reused < 0 ? [] : free.splice(reused, 1);
    const id = box?.id ?? newId();
    const patch: BoxPatch = box ? {} : { grade: group.grade };
    if (box?.position !== position) patch.position = position;
    // The trader wrote these down for other baskets.
    if (box && box.trader_baskets !== null) patch.trader_baskets = null;
    if (box && box.trader_kg !== null) patch.trader_kg = null;
    if (Object.keys(patch).length > 0) boxes[id] = patch;
    for (const basket of group.baskets) {
      if (basket.box_id !== id) {
        baskets.push(changed(basket, { box_id: id }, now));
      }
    }
  });
  return { boxes, baskets };
}

// ------------------------------------------------------------------ The way back

/**
 * The changes that undo others, made from what was there before them. A basket that was
 * new is taken out of the count; a box that was new is empty then, and so it is gone.
 */
export function undoOf(
  { lot, boxes, baskets }: Changes,
  before: { lot: Lot; boxes: Box[]; baskets: Basket[] },
  now: number,
): Changes {
  const undo: Changes = {};
  if (lot) {
    undo.lot = Object.fromEntries(
      Object.keys(lot).map((key) => [key, before.lot[key as keyof LotPatch]]),
    );
  }
  if (boxes) {
    undo.boxes = {};
    for (const [id, patch] of Object.entries(boxes)) {
      const old = before.boxes.find((box) => box.id === id);
      if (!old) continue;
      undo.boxes[id] = Object.fromEntries(
        Object.keys(patch).map((key) => [key, old[key as keyof BoxPatch]]),
      );
    }
  }
  if (baskets) {
    const old = new Map(before.baskets.map((basket) => [basket.id, basket]));
    undo.baskets = baskets.map((basket) => {
      const version = old.get(basket.id);
      const later = Math.max(now, basket.changed_ms + 1);
      return version
        ? { ...version, changed_ms: later }
        : { ...basket, deleted_at: now, changed_ms: later };
    });
  }
  return undo;
}

/** A box as it is after a patch, whether it was there before or not. */
export const patchedBox = (
  id: string,
  box: Box | undefined,
  patch: BoxPatch,
): Box => ({ ...NEW_BOX, ...box, ...patch, id });
