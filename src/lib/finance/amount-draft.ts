import {
  itemAmount,
  parseQuantity,
  priceFromAmount,
  type LineItem,
} from "@/lib/finance/items";

/**
 * The amount of an income or expense while it is being filled in: a list of items with
 * prices that adds up to it (FR-E06, FR-F25), or only a total. Nothing has to be valid yet.
 */

/** An item while it is being typed. */
export type DraftItem = {
  key: number;
  name: string;
  quantity: string;
  unit: string;
  /** Always positive here; `discount` gives the sign. */
  unit_price: number | null;
  /** Set when the line total leads and the price follows from it (FR-E07). */
  amount: number | null;
  discount: boolean;
};

/** An item as the form sends it: null where nothing valid was typed yet. */
export type SentItem = Omit<LineItem, "quantity" | "unit_price"> & {
  quantity: number | null;
  unit_price: number | null;
};

export const toDraftItems = (items: SentItem[]): DraftItem[] =>
  items.map(({ name, quantity, unit, unit_price }, key) => ({
    key,
    name,
    quantity: String(quantity ?? "").replace(".", ","),
    unit,
    unit_price: unit_price === null ? null : Math.abs(unit_price),
    // A price with decimals came from a line total.
    amount:
      unit_price === null || quantity === null || Number.isInteger(unit_price)
        ? null
        : Math.abs(itemAmount({ quantity, unit_price })),
    discount: unit_price !== null && unit_price < 0,
  }));

export const blankItem = (key = 0): DraftItem => ({
  key,
  name: "",
  quantity: "1",
  unit: "",
  unit_price: null,
  amount: null,
  discount: false,
});

export const isBlank = (item: DraftItem) =>
  !item.name.trim() && item.unit_price === null && item.amount === null;

/** Price of one, positive: as typed, or the typed line total ÷ quantity. */
export function draftPrice({ amount, quantity, unit_price }: DraftItem) {
  if (amount === null) return unit_price;
  const count = parseQuantity(quantity);
  return count === null ? null : priceFromAmount(amount, count);
}

const readDraft = (draft: DraftItem): SentItem => {
  const price = draftPrice(draft);
  return {
    name: draft.name.trim(),
    quantity: parseQuantity(draft.quantity),
    unit: draft.unit.trim(),
    unit_price: price !== null && draft.discount ? -price : price,
  };
};

/** The item as it would be saved, or null while something is missing. */
export function finishedItem(draft: DraftItem): LineItem | null {
  const { name, quantity, unit, unit_price } = readDraft(draft);
  return name && quantity !== null && unit_price !== null
    ? { name, quantity, unit, unit_price }
    : null;
}

export const finishedItems = (drafts: DraftItem[]): LineItem[] =>
  drafts.flatMap((draft) => finishedItem(draft) ?? []);

/** What is sent on save; empty rows are left out, half-filled ones refused. */
export const toSentItems = (drafts: DraftItem[]): SentItem[] =>
  drafts.filter((item) => !isBlank(item)).map(readDraft);

/** Line total, positive also for a discount; null while nothing is known. */
export function draftAmount(draft: DraftItem) {
  const { amount, unit_price } = draft;
  if (amount !== null || unit_price === null) return amount;
  return itemAmount({
    quantity: parseQuantity(draft.quantity) ?? 0,
    unit_price,
  });
}

export const draftTotal = (drafts: DraftItem[]) =>
  drafts.reduce(
    (sum, item) => sum + (item.discount ? -1 : 1) * (draftAmount(item) ?? 0),
    0,
  );

export const nextKey = (drafts: DraftItem[]) =>
  Math.max(-1, ...drafts.map((item) => item.key)) + 1;

/** The amount of a record in its form. */
export type AmountDraft = {
  /** True for a list of items, false for only a total. */
  itemized: boolean;
  items: DraftItem[];
  /** The total as typed, while there is no list. */
  total: number | null;
  /** What the receipt or the saved record says; the items have to agree with it. */
  expected?: number;
};

export function startAmount({
  id,
  amount,
  items,
}: {
  /** Of a record that is edited. */
  id?: string;
  amount?: number;
  items?: SentItem[];
}): AmountDraft {
  const listed = items !== undefined && items.length > 0;
  return {
    // A new record starts as a list; one with only a total stays that way.
    itemized: listed || amount === undefined,
    items: listed ? toDraftItems(items) : [blankItem()],
    total: amount ?? null,
    // Editing prices is meant to change the total of a saved list.
    expected: id && listed ? undefined : amount,
  };
}

/** What will be saved as the amount; null while nothing was typed. */
export const amountOf = ({
  itemized,
  items,
  total,
}: AmountDraft): number | null => (itemized ? draftTotal(items) : total);

/** The items that will be saved with it; undefined for only a total. */
export const itemsOf = ({
  itemized,
  items,
}: AmountDraft): SentItem[] | undefined =>
  itemized ? toSentItems(items) : undefined;

/** The items do not add up to the receipt yet: that must be settled before saving. */
export const isUnsettled = ({ itemized, items, expected }: AmountDraft) =>
  itemized && expected !== undefined && expected !== draftTotal(items);

/**
 * From a list to only a total and back; what was typed stays. An empty list starts
 * with `named`: what the record is known to be for, prices still missing perhaps.
 */
export function switchWay(
  draft: AmountDraft,
  named: SentItem[] = [],
): AmountDraft {
  if (draft.itemized) {
    return {
      ...draft,
      itemized: false,
      total: draft.expected ?? (draftTotal(draft.items) || null),
    };
  }
  return {
    ...draft,
    itemized: true,
    items:
      named.length > 0 && draft.items.every(isBlank)
        ? toDraftItems(named)
        : draft.items,
    expected: draft.total ?? undefined,
  };
}
