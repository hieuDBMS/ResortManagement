import { describe, expect, it } from "vitest";

import {
  basketsLeft,
  boxViews,
  chosen,
  contentOf,
  firstTarget,
  fullness,
  newBox,
  numberOf,
  resume,
  sheetsOf,
  targetForGrade,
  targetOf,
  usualBoxSize,
  weigh,
  weighedAt,
  type Target,
} from "@/lib/fish/boxes";
import type { Basket, Box, Changes, Lot } from "@/lib/fish/types";
import { patchedBox } from "@/lib/fish/rearrange";
import { baskets, book, box, EVENING } from "@/test/fish-fixtures";

/** Weighs a row of baskets as the screen does, and gives what is in the book then. */
function night(weights: number[], lot: Partial<Lot> = {}) {
  let boxes: Box[] = [];
  let rows: Basket[] = [];
  let id = 0;
  const next = () => `n${++id}`;
  let target: Target = firstTarget(book(boxes, rows, lot), next());
  const apply = (changes: Changes) => {
    for (const [boxId, patch] of Object.entries(changes.boxes ?? {})) {
      const old = boxes.find((b) => b.id === boxId);
      boxes = [
        ...boxes.filter((b) => b.id !== boxId),
        patchedBox(boxId, old, patch),
      ];
    }
    const changed = changes.baskets ?? [];
    rows = [
      ...rows.filter((row) => !changed.some((c) => c.id === row.id)),
      ...changed,
    ];
  };
  weights.forEach((kg, index) => {
    const result = weigh(book(boxes, rows, lot), target, kg, {
      at: EVENING + index * 1000,
      id: next(),
      nextId: next(),
    });
    apply(result.changes);
    target = result.next;
  });
  return { ...book(boxes, rows, lot), target };
}

const kgOf = (views: { number: number; kg: number }[]) =>
  views.map(({ number, kg }) => [number, kg]);

describe("the number of a box (FR-W03)", () => {
  it("goes up by itself each time a box is full", () => {
    const { views, target } = night([40, 40, 30, 50, 50, 20], {
      box_rule: "kg",
      box_size: 100,
    });
    expect(kgOf(views)).toEqual([
      [1, 110],
      [2, 100],
      [3, 20],
    ]);
    expect(numberOf(views, target)).toBe(3);
  });

  it("shows the next number as soon as a box is full, before it has a basket", () => {
    const { views, target } = night([60, 60]);
    expect(views).toHaveLength(1);
    expect(numberOf(views, target)).toBe(2);
  });

  it("counts baskets instead of kilos when asked to", () => {
    const { views } = night([1, 1, 1, 1, 1], {
      box_rule: "baskets",
      box_size: 2,
    });
    expect(views.map((view) => view.baskets.length)).toEqual([2, 2, 1]);
  });

  it("never moves on by itself when boxes are changed by hand", () => {
    const { views } = night([500, 500, 500], { box_rule: "manual" });
    expect(views).toHaveLength(1);
  });

  it("goes down when a box loses its last basket", () => {
    const boxes = [box("a", 1), box("b", 2), box("c", 3)];
    const rows = [
      ...baskets("a", [10]),
      ...baskets("b", [20]).map((b) => ({ ...b, deleted_at: 1 })),
      ...baskets("c", [30]),
    ];
    expect(boxViews(boxes, rows).map(({ id, number }) => [id, number])).toEqual(
      [
        ["a", 1],
        ["c", 2],
      ],
    );
  });

  it("goes back into the emptied last box", () => {
    const after = night([60, 60, 30]);
    const rows = after.baskets.map((row) =>
      row.kg === 30 ? { ...row, deleted_at: 1 } : row,
    );
    const views = boxViews(after.boxes, rows);
    expect(views).toHaveLength(1);
    expect(numberOf(views, after.target)).toBe(2);
  });

  it("takes more on top of a full box only when somebody chose it", () => {
    const full = book([box("a", 1)], baskets("a", [60, 60]));
    const ids = { at: EVENING, id: "x", nextId: "y" };
    const [view] = full.views;
    expect(weigh(full, chosen(full.lot, view), 10, ids)).toMatchObject({
      filled: false,
      next: { id: "a", stay: true },
    });
    expect(weigh(full, targetOf(view), 10, ids)).toMatchObject({
      filled: true,
      next: { id: "y", position: 2 },
    });
    // Choosing a box that has room is no wish to overfill it.
    const open = book([box("a", 1)], baskets("a", [60]));
    expect(chosen(open.lot, open.views[0]).stay).toBeUndefined();
  });

  it("puts a box between two others where it belongs", () => {
    const boxes = [box("a", 1), box("c", 2), box("b", 1.5)];
    const rows = ["a", "b", "c"].flatMap((id) => baskets(id, [10]));
    expect(boxViews(boxes, rows).map((view) => view.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });
});

describe("how full a box is", () => {
  const rule = { box_rule: "kg", box_size: 100 } as const;

  it("says how many baskets still fit", () => {
    expect(fullness(rule, { kg: 45, count: 3 })).toBe(0.45);
    expect(basketsLeft(rule, { kg: 45, count: 3 })).toBe(4);
    expect(basketsLeft(rule, { kg: 0, count: 0 })).toBeNull();
    expect(basketsLeft(rule, { kg: 120, count: 8 })).toBeNull();
    expect(
      basketsLeft({ box_rule: "baskets", box_size: 30 }, { kg: 45, count: 3 }),
    ).toBe(27);
  });

  it("says nothing when boxes are changed by hand", () => {
    const manual = { box_rule: "manual", box_size: 100 } as const;
    expect(fullness(manual, { kg: 45, count: 3 })).toBeNull();
    expect(basketsLeft(manual, contentOf(undefined))).toBeNull();
  });

  it("offers what the boxes so far really held", () => {
    const views = boxViews(
      [box("a", 1), box("b", 2), box("c", 3), box("d", 4)],
      [
        ...baskets("a", [523]),
        ...baskets("b", [498]),
        ...baskets("c", [611]),
        ...baskets("d", [12]),
      ],
    );
    expect(usualBoxSize(views, "kg")).toBe(520);
    expect(usualBoxSize(views, "baskets")).toBe(1);
    expect(usualBoxSize(views.slice(0, 2), "kg")).toBeNull();
  });
});

describe("two grades of fish at the same time", () => {
  const both = book(
    [box("a1", 1), box("b1", 2, { grade: "b" })],
    [...baskets("a1", [60, 60]), ...baskets("b1", [15], EVENING + 900_000)],
  );

  it("goes on with the open box of each grade", () => {
    expect(targetForGrade(both, "b", "new").id).toBe("b1");
    // That of grade a is full: the next one is behind all the others.
    expect(targetForGrade(both, "a", "new")).toEqual({
      id: "new",
      position: 3,
      grade: "a",
    });
  });

  it("starts where the latest basket went", () => {
    expect(firstTarget(both, "new").id).toBe("b1");
    expect(firstTarget(book([], []), "new")).toEqual({
      id: "new",
      position: 1,
      grade: "a",
    });
  });

  it("puts a new box behind the empty ones too", () => {
    expect(newBox({ boxes: [box("x", 4)] }, "a", "new").position).toBe(5);
  });
});

describe("a phone that comes back to a lot", () => {
  const start = book(
    [box("a", 1), box("b", 2)],
    [...baskets("a", [60, 50]), ...baskets("b", [30], EVENING + 90_000)],
  );
  const kept = { id: "a", position: 1, grade: "a", latest: "b" };

  it("goes on with its own box", () => {
    expect(resume(start, { ...kept, stay: true }, "new").id).toBe("a");
    expect(resume(start, { ...kept, id: "b" }, "new").id).toBe("b");
  });

  it("does not go on with a box that another phone filled up", () => {
    // The last box of the grade still has room.
    expect(resume(start, kept, "new").id).toBe("b");
  });

  it("follows when another phone went on, or the boxes were split again", () => {
    const later = book(
      [...start.boxes, box("c", 3)],
      [...start.baskets, ...baskets("c", [20], EVENING + 180_000)],
    );
    expect(resume(later, { ...kept, stay: true }, "new").id).toBe("c");
    expect(resume(later, null, "new").id).toBe("c");
  });
});

describe("the order of the baskets", () => {
  it("does not depend on a clock that was set back", () => {
    const rows = baskets("a", [10, 10]);
    const last = rows[1].weighed_at;
    expect(weighedAt(rows, last + 5)).toBe(last + 5);
    expect(weighedAt(rows, last - 5)).toBe(last + 1);
    // Another phone that is a day ahead.
    expect(weighedAt(rows, last - 86_400_000)).toBe(last - 86_400_000);
  });

  it("fills the paper table column by column", () => {
    const weights = Array.from({ length: 27 }, (_, i) => i + 1);
    const [first, second] = sheetsOf(baskets("a", weights));
    expect(first.columns[1].map((b) => b.kg)).toEqual([6, 7, 8, 9, 10]);
    expect(first.sums).toEqual([15, 40, 65, 90, 115]);
    expect(first.kg).toBe(325);
    expect(second.start).toBe(25);
    expect(second.kg).toBe(53);
  });
});
