import { sumKg } from "@/lib/fish/kg";
import type { Basket, Box, Changes, Lot } from "@/lib/fish/types";

/**
 * The boxes of a lot, numbered by themselves (FR-W03). The number of a box is its place
 * among the boxes that have fish in them: a full box is followed by the next number, and
 * a box that loses its last basket is gone, with the later ones counting on without a gap.
 */

/** A box that has fish in it. */
export type BoxView = Box & {
  number: number;
  /** In the order they were weighed, without those taken out. */
  baskets: Basket[];
  kg: number;
};

/** A lot with its boxes worked out. */
export type Book = {
  lot: Lot;
  /** All of them, also the empty ones. */
  boxes: Box[];
  views: BoxView[];
};

/**
 * The box that the next basket goes into. A new one exists only on this phone until its
 * first basket, so that opening a box too early leaves nothing behind.
 */
export type Target = Pick<Box, "id" | "position" | "grade"> & {
  /** Somebody chose this box when it was full: it takes more, and never moves on by itself. */
  stay?: boolean;
};

const byPlace = (a: Box, b: Box) =>
  a.position - b.position || (a.id < b.id ? -1 : 1);

export const byTime = (a: Basket, b: Basket) =>
  a.weighed_at - b.weighed_at || (a.id < b.id ? -1 : 1);

export function boxViews(boxes: Box[], baskets: Basket[]): BoxView[] {
  const inside = new Map<string, Basket[]>();
  for (const basket of baskets) {
    if (basket.deleted_at) continue;
    const list = inside.get(basket.box_id);
    if (list) list.push(basket);
    else inside.set(basket.box_id, [basket]);
  }
  return boxes
    .filter((box) => inside.has(box.id))
    .sort(byPlace)
    .map((box, index) => {
      const own = inside.get(box.id)!.sort(byTime);
      return {
        ...box,
        number: index + 1,
        baskets: own,
        kg: sumKg(own.map((basket) => basket.kg)),
      };
    });
}

type Rule = Pick<Lot, "box_rule" | "box_size">;
type Content = { kg: number; count: number };

export const contentOf = (box: BoxView | undefined): Content => ({
  kg: box?.kg ?? 0,
  count: box?.baskets.length ?? 0,
});

/** How full a box is: 1 is full. Null when somebody decides that by hand. */
export function fullness(rule: Rule, { kg, count }: Content): number | null {
  if (rule.box_rule === "manual") return null;
  return (rule.box_rule === "kg" ? kg : count) / rule.box_size;
}

export const isFull = (rule: Rule, content: Content): boolean =>
  (fullness(rule, content) ?? 0) >= 1;

/** How many more baskets fit, going by the ones that are in; null when nobody can say. */
export function basketsLeft(rule: Rule, content: Content): number | null {
  if (rule.box_rule === "manual" || isFull(rule, content)) return null;
  if (rule.box_rule === "baskets") return rule.box_size - content.count;
  if (content.count === 0) return null;
  const average = content.kg / content.count;
  return Math.ceil((rule.box_size - content.kg) / average);
}

const lastPosition = (boxes: Box[]) =>
  boxes.reduce((last, box) => Math.max(last, box.position), 0);

export const targetOf = ({ id, position, grade }: Box): Target => ({
  id,
  position,
  grade,
});

/** A box that a person chooses, also a full one: "Vẫn hộp này", or one basket on top. */
export const chosen = (rule: Rule, box: BoxView): Target =>
  isFull(rule, contentOf(box))
    ? { ...targetOf(box), stay: true }
    : targetOf(box);

/** An empty box behind all the others. */
export const newBox = (
  { boxes }: Pick<Book, "boxes">,
  grade: string,
  id: string,
): Target => ({ id, position: lastPosition(boxes) + 1, grade });

export const viewOf = (
  views: BoxView[],
  target: Pick<Target, "id">,
): BoxView | undefined => views.find((box) => box.id === target.id);

/** The number that a box has, or will have with its first basket. */
export const numberOf = (views: BoxView[], target: Target): number =>
  viewOf(views, target)?.number ??
  views.filter((box) => box.position < target.position).length + 1;

/** The last box of a grade while it has room, else a new one. */
export function targetForGrade(book: Book, grade: string, id: string): Target {
  const last = book.views.filter((box) => box.grade === grade).at(-1);
  return last && !isFull(book.lot, contentOf(last))
    ? targetOf(last)
    : newBox(book, grade, id);
}

/** The box that the latest basket of the lot went into, from whatever phone. */
export function latestBox(views: BoxView[]): BoxView | undefined {
  let latest: BoxView | undefined;
  for (const box of views) {
    if (!latest || byTime(latest.baskets.at(-1)!, box.baskets.at(-1)!) < 0) {
      latest = box;
    }
  }
  return latest;
}

/** Where a phone goes on that has not weighed this lot yet: after the latest basket. */
export function firstTarget(book: Book, id: string): Target {
  const latest = latestBox(book.views);
  return latest
    ? goOnFrom(book, targetOf(latest), id)
    : newBox(book, book.lot.pricing.grades[0].id, id);
}

/** The box itself, or the next one of its grade when it has been filled in the meantime. */
export function goOnFrom(book: Book, target: Target, id: string): Target {
  return !target.stay && isFull(book.lot, contentOf(viewOf(book.views, target)))
    ? targetForGrade(book, target.grade, id)
    : target;
}

/** What a phone remembers of where it was: its box, and where the latest basket was then. */
export type Kept = Target & { latest?: string };

/**
 * Where a phone goes on that comes back to a lot: into its own box, unless the book went
 * on without it, because another phone weighed or the boxes were split again.
 */
export function resume(book: Book, kept: Kept | null, id: string): Target {
  if (!kept || kept.latest !== latestBox(book.views)?.id) {
    return firstTarget(book, id);
  }
  return goOnFrom(book, kept, id);
}

/** The nearest box before or after that has fish in it. */
export function neighbour(
  views: BoxView[],
  target: Target,
  step: -1 | 1,
): BoxView | undefined {
  return step < 0
    ? views.filter((box) => box.position < target.position).at(-1)
    : views.find((box) => box.position > target.position);
}

/** Baskets stay in the order they were weighed, also when the phone's clock is set back. */
export function weighedAt(baskets: Basket[], now: number): number {
  const latest = baskets.reduce((max, b) => Math.max(max, b.weighed_at), 0);
  // Another phone's clock may be far off: one such basket must not push the others along.
  return latest >= now && latest - now < 3_600_000 ? latest + 1 : now;
}

/**
 * One basket into the box at hand. When that box is full then, the next basket goes into
 * the next one: `filled` says so. Not when somebody chose the box although it was full.
 */
export function weigh(
  book: Book,
  target: Target,
  kg: number,
  { at, id, nextId }: { at: number; id: string; nextId: string },
): { changes: Changes; next: Target; filled: boolean } {
  const { position, grade, stay } = target;
  const known = book.boxes.some((box) => box.id === target.id);
  const before = contentOf(viewOf(book.views, target));
  const after = { kg: sumKg([before.kg, kg]), count: before.count + 1 };
  const filled = !stay && isFull(book.lot, after);
  const boxes = known ? undefined : { [target.id]: { position, grade } };
  const later = {
    ...book,
    // The box may be new: the next one goes behind it.
    boxes: known
      ? book.boxes
      : [...book.boxes, { ...NEW_BOX, id: target.id, position, grade }],
    views: book.views.filter((box) => box.position > position),
  };
  return {
    changes: {
      ...(boxes ? { boxes } : {}),
      baskets: [{ id, box_id: target.id, kg, weighed_at: at, changed_ms: at }],
    },
    next: filled ? targetForGrade(later, grade, nextId) : target,
    filled,
  };
}

/** What a box has before anybody says otherwise. */
export const NEW_BOX = {
  position: 1,
  grade: "a",
  price: null,
  trader_baskets: null,
  trader_kg: null,
} satisfies Omit<Box, "id">;

/** The middle one of the weights or counts, which one odd box does not move. */
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
};

/**
 * What the boxes so far really held, offered as the size of a full box. The last box is
 * still being filled, and one box alone says nothing.
 */
export function usualBoxSize(
  views: BoxView[],
  rule: "kg" | "baskets",
): number | null {
  const done = views.slice(0, -1);
  if (done.length < 2) return null;
  return rule === "kg"
    ? Math.round(median(done.map((box) => box.kg)) / 10) * 10
    : Math.round(median(done.map((box) => box.baskets.length)));
}

/**
 * The count at which somebody moves on by hand every time: 25, 25, 25 is a habit, 31, 18, 40
 * is none. The last box is still being filled. One box that differs is a slip.
 */
export function usualCount(counts: number[]): number | null {
  const done = counts.slice(0, -1);
  if (done.length < 2) return null;
  const usual = median(done);
  const alike = done.filter((count) => count === usual).length;
  return alike >= Math.max(2, done.length * 0.75) ? usual : null;
}

// ------------------------------------------------------------------ The paper table

/** 5 columns of 5 baskets, filled column by column, as in the books of both sides. */
export type Sheet = {
  columns: Basket[][];
  sums: number[];
  kg: number;
  /** Place of its first basket in the box, from 0. */
  start: number;
};

export const COLUMN = 5;
export const SHEET = COLUMN * COLUMN;

export function sheetsOf(baskets: Basket[]): Sheet[] {
  const sheets: Sheet[] = [];
  for (let start = 0; start < baskets.length; start += SHEET) {
    const page = baskets.slice(start, start + SHEET);
    const columns: Basket[][] = [];
    for (let i = 0; i < page.length; i += COLUMN) {
      columns.push(page.slice(i, i + COLUMN));
    }
    const sums = columns.map((column) => sumKg(column.map(({ kg }) => kg)));
    sheets.push({ columns, sums, kg: sumKg(sums), start });
  }
  return sheets;
}
