import { describe, expect, it } from "vitest";

import { boxViews } from "@/lib/fish/boxes";
import {
  corrected,
  cutBox,
  mergeBoxes,
  patchedBox,
  splitBaskets,
  splitBoxes,
  splitGroups,
  undoOf,
} from "@/lib/fish/rearrange";
import type { Basket, Box, Changes } from "@/lib/fish/types";
import { baskets, book, box, EVENING } from "@/test/fish-fixtures";

type Night = ReturnType<typeof book>;
const LATER = EVENING + 3_600_000;

function after(before: Night, changes: Changes): Night {
  const boxes = new Map<string, Box>(before.boxes.map((b) => [b.id, b]));
  for (const [id, patch] of Object.entries(changes.boxes ?? {})) {
    boxes.set(id, patchedBox(id, boxes.get(id), patch));
  }
  const rows = new Map<string, Basket>(before.baskets.map((b) => [b.id, b]));
  for (const row of changes.baskets ?? []) rows.set(row.id, row);
  return book([...boxes.values()], [...rows.values()], before.lot);
}
const shape = ({ views }: Pick<Night, "views">) =>
  views.map((view) => view.baskets.map(({ kg }) => kg));
const ids = () => {
  let n = 0;
  return () => `new${++n}`;
};

describe("putting baskets into other boxes (FR-W04)", () => {
  const two = book(
    [
      box("a", 1, { trader_kg: 30, trader_baskets: 2 }),
      box("b", 2, { trader_kg: 25 }),
      box("c", 3),
    ],
    [
      ...baskets("a", [10, 20]),
      ...baskets("b", [12, 13], EVENING + 60_000),
      ...baskets("c", [5], EVENING + 120_000),
    ],
  );

  it("joins two boxes, and the later ones count down", () => {
    const joined = after(two, mergeBoxes(two.views[1], two.views[0], LATER));
    expect(shape(joined)).toEqual([[10, 20, 12, 13], [5]]);
    expect(joined.views[0]).toMatchObject({
      number: 1,
      trader_kg: 55,
      trader_baskets: 2,
    });
    expect(joined.views[1]).toMatchObject({ id: "c", number: 2 });
  });

  it("cuts a box where the next one began", () => {
    const cut = after(two, cutBox(two, two.views[0], "a2", "new", LATER));
    expect(shape(cut)).toEqual([[10], [20], [12, 13], [5]]);
    expect(cut.views.map((view) => view.number)).toEqual([1, 2, 3, 4]);
    // Nothing would be left in the box.
    expect(cutBox(two, two.views[0], "a1", "new", LATER)).toEqual({});
  });

  it("remembers the first weight of a basket through every correction", () => {
    const [basket] = two.baskets;
    const twice = corrected(corrected(basket, 11, 5), 12, 5);
    expect(twice).toMatchObject({ kg: 12, first_kg: 10 });
    // Later than the version it replaces, though the clock is behind.
    expect(twice.changed_ms).toBe(basket.changed_ms + 2);
  });
});

describe("splitting a night into boxes afterwards", () => {
  const long = book([box("a", 1)], baskets("a", [40, 40, 40, 30, 80, 10]));

  it("cuts by kilos, by baskets or where nobody weighed", () => {
    const rows = long.baskets;
    const sizes = (groups: Basket[][]) => groups.map((group) => group.length);
    expect(sizes(splitBaskets(rows, { by: "kg", size: 100 }))).toEqual([
      3, 2, 1,
    ]);
    expect(sizes(splitBaskets(rows, { by: "baskets", size: 4 }))).toEqual([
      4, 2,
    ]);
    const pause = rows.map((row, index) =>
      index < 2 ? row : { ...row, weighed_at: row.weighed_at + 900_000 },
    );
    expect(sizes(splitBaskets(pause, { by: "pause", minutes: 10 }))).toEqual([
      2, 4,
    ]);
  });

  it("numbers the boxes anew and loses no basket", () => {
    const rule = { by: "kg", size: 100 } as const;
    const split = after(long, splitBoxes(long, "all", rule, ids(), LATER));
    expect(shape(split)).toEqual([[40, 40, 40], [30, 80], [10]]);
    expect(split.views.map((view) => view.number)).toEqual([1, 2, 3]);
    // The first box stays what it was, and doing it again changes nothing.
    expect(split.views[0].id).toBe("a");
    expect(splitBoxes(split, "all", rule, ids(), LATER)).toEqual({
      boxes: {},
      baskets: [],
    });
  });

  it("splits one box between its neighbours", () => {
    const three = book(
      [box("a", 1), box("b", 2), box("c", 3)],
      [
        ...baskets("a", [5]),
        ...baskets("b", [60, 50, 60, 50], EVENING + 60_000),
        ...baskets("c", [7], EVENING + 300_000),
      ],
    );
    const changes = splitBoxes(
      three,
      "b",
      { by: "kg", size: 100 },
      ids(),
      LATER,
    );
    expect(shape(after(three, changes))).toEqual([
      [5],
      [60, 50],
      [60, 50],
      [7],
    ]);
  });

  it("keeps two grades apart, and forgets what the trader wrote for other boxes", () => {
    const mixed = book(
      [box("a", 1, { trader_kg: 160 }), box("b", 2, { grade: "b" })],
      [...baskets("a", [80, 80]), ...baskets("b", [30, 30], EVENING + 10_000)],
    );
    const rule = { by: "kg", size: 80 } as const;
    expect(
      splitGroups(mixed.views, "all", rule).map((group) => group.grade),
    ).toEqual(["a", "b", "a"]);
    const split = after(mixed, splitBoxes(mixed, "all", rule, ids(), LATER));
    expect(split.views.map((view) => view.grade)).toEqual(["a", "b", "a"]);
    expect(split.views[0].trader_kg).toBeNull();
  });
});

describe("undo", () => {
  const start = book(
    [box("a", 1, { trader_kg: 9 })],
    baskets("a", [40, 40, 40]),
    { buyer_name: "Anh Ba" },
  );
  const undone = (changes: Changes) => {
    const later = after(start, changes);
    return after(later, undoOf(changes, start, LATER));
  };

  it("brings the boxes back after a split", () => {
    const split = splitBoxes(
      start,
      "all",
      { by: "baskets", size: 1 },
      ids(),
      LATER,
    );
    expect(after(start, split).views).toHaveLength(3);
    const back = undone(split);
    expect(shape(back)).toEqual(shape(start));
    expect(back.views[0].trader_kg).toBe(9);
  });

  it("takes a new basket out, together with its new box", () => {
    const back = undone({
      boxes: { b: { position: 2 } },
      baskets: baskets("b", [7], LATER),
    });
    expect(shape(back)).toEqual(shape(start));
    // It stays in the book, among those taken out.
    expect(back.baskets.find((row) => row.id === "b1")?.deleted_at).toBe(LATER);
  });

  it("gives fields of the lot their old values", () => {
    const undo = undoOf(
      { lot: { buyer_name: "Chị Tư", shrink_pct: 3 } },
      start,
      LATER,
    );
    expect(undo).toEqual({ lot: { buyer_name: "Anh Ba", shrink_pct: 0 } });
  });

  it("is always later than what it undoes", () => {
    const [row] = start.baskets;
    const change = corrected(row, 99, LATER);
    const [back] = undoOf({ baskets: [change] }, start, EVENING).baskets!;
    expect(back.kg).toBe(40);
    expect(back.changed_ms).toBeGreaterThan(change.changed_ms);
    expect(boxViews(start.boxes, [back])[0].kg).toBe(40);
  });
});
