import { goodsOf, itemKey, type LineItem } from "@/lib/finance/items";
import { round3, unitsOf, type Units } from "@/lib/inventory/stock";
import type { Option } from "@/lib/finance/types";
import type { Balance, Item } from "@/lib/inventory/types";
import { searchText } from "@/lib/search";

/**
 * Which goods of the stock a bill used (FR-I15, ADR 0027). A line of a bill is a name and
 * a unit; it takes goods only when the manager said once what it is, or when an item of the
 * stock has exactly that name. Anything else is only proposed: "bơ" and "bò" are not the
 * same, and a dish that is cooked has nothing to do with the stock.
 *
 * The form, the list and the save all ask here, so what is shown is what happens.
 */

export type SaleItem = Units & Pick<Item, "id" | "name" | "sku" | "is_active">;

/** What the manager chose for a line of a bill; without an item it never takes goods. */
export type SaleLink = {
  /** `itemKey(name, unit)` */
  key: string;
  name: string;
  unit: string;
  item_id: string | null;
  /** In the base unit of the item, for one sold. */
  quantity: number;
};

/** Everything that decides what a bill takes. */
export type SaleStock = {
  items: SaleItem[];
  balances: Balance[];
  links: SaleLink[];
  /** Those in use. */
  warehouses: Option[];
  /** The one that sold goods leave from; null while there is none. */
  warehouse: Option | null;
  /** Bills before this day take nothing by themselves. */
  from: string;
};

export type SoldLine = Pick<LineItem, "name" | "unit">;

export type SaleMatch =
  | {
      kind: "item";
      item: SaleItem;
      /** In the base unit, for one sold. */
      each: number;
    }
  /** The manager said that it is not in the stock. */
  | { kind: "none" }
  /** Nobody said yet; `similar` items may be it. */
  | { kind: "unknown"; similar: SaleItem[] };

const plain = (text: string) =>
  text.normalize("NFC").replace(/\s+/g, " ").trim().toLocaleLowerCase("vi");

/** How many of the base unit one `unit` is; null for a unit the item does not have. */
export function eachOf(item: Units, unit: string): number | null {
  if (!unit.trim()) return 1;
  return (
    unitsOf(item).find(({ name }) => plain(name) === plain(unit))?.factor ??
    null
  );
}

export function matchSale(
  line: SoldLine,
  { items, links }: Pick<SaleStock, "items" | "links">,
): SaleMatch {
  const key = itemKey(line.name, line.unit);
  const link = links.find((known) => known.key === key);
  if (link) {
    if (!link.item_id) return { kind: "none" };
    const item = items.find(({ id }) => id === link.item_id);
    if (item?.is_active) return { kind: "item", item, each: link.quantity };
  }
  const active = items.filter((item) => item.is_active);
  const same = active.filter((item) => plain(item.name) === plain(line.name));
  if (same.length === 1) {
    const each = eachOf(same[0], line.unit);
    if (each !== null) return { kind: "item", item: same[0], each };
  }
  return { kind: "unknown", similar: similarGoods(line.name, active) };
}

export type SalePlan = {
  /** One line per item, in its base unit. */
  lines: Array<{ item: SaleItem; quantity: number }>;
  /** Sold lines that nobody placed yet, each name once. */
  unknown: Array<SoldLine & { similar: SaleItem[] }>;
};

/** What a bill takes from the stock. A free drink counts, a discount does not. */
export function planSale(
  sold: LineItem[],
  stock: Pick<SaleStock, "items" | "links">,
): SalePlan {
  const lines = new Map<string, SalePlan["lines"][number]>();
  const unknown = new Map<string, SalePlan["unknown"][number]>();
  for (const { name, unit, quantity } of goodsOf(sold)) {
    if (!name.trim() || !(quantity > 0)) continue;
    const match = matchSale({ name, unit }, stock);
    if (match.kind === "none") continue;
    if (match.kind === "unknown") {
      unknown.set(itemKey(name, unit), { name, unit, similar: match.similar });
      continue;
    }
    const line = lines.get(match.item.id) ?? { item: match.item, quantity: 0 };
    line.quantity = round3(line.quantity + quantity * match.each);
    lines.set(match.item.id, line);
  }
  return {
    lines: [...lines.values()].filter(({ quantity }) => quantity > 0),
    unknown: [...unknown.values()],
  };
}

/** The goods issue that an income has now. */
export type SaleDocument = {
  id: string;
  number: string;
  income_id: string;
  doc_date: string;
  lines: Array<{ item_id: string; quantity: number }>;
};

export type SaleState = "done" | "pending" | null;

/**
 * Whether the goods of an income left the stock: "done", "pending" when they did not or
 * when the bill says something else now, and null when it has nothing to do with the stock.
 */
export function saleState(
  income: { income_date: string; items: LineItem[] },
  stock: Pick<SaleStock, "items" | "links" | "from">,
  document: Pick<SaleDocument, "doc_date" | "lines"> | undefined,
): SaleState {
  if (!document && income.income_date < stock.from) return null;
  const { lines } = planSale(income.items, stock);
  if (!document) return lines.length > 0 ? "pending" : null;
  const taken = new Map<string, number>();
  for (const { item_id, quantity } of document.lines) {
    taken.set(item_id, round3((taken.get(item_id) ?? 0) + quantity));
  }
  const same =
    document.doc_date === income.income_date &&
    taken.size === lines.length &&
    lines.every(({ item, quantity }) => taken.get(item.id) === quantity);
  return same ? "done" : "pending";
}

/** What is left of an item where sold goods leave from, with what this bill took already. */
export function leftFor(
  itemId: string,
  { balances, warehouse }: Pick<SaleStock, "balances" | "warehouse">,
  document?: Pick<SaleDocument, "lines">,
): number {
  const own = document?.lines ?? [];
  return round3(
    balances
      .filter(
        (row) => row.item_id === itemId && row.warehouse_id === warehouse?.id,
      )
      .reduce((sum, row) => sum + row.quantity, 0) +
      own
        .filter((line) => line.item_id === itemId)
        .reduce((sum, line) => sum + line.quantity, 0),
  );
}

// ---------------------------------------------------------------- What looks alike

const words = (text: string) => [
  ...new Set(
    searchText(text)
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  ),
];

/** Letters to change, add or take away to make one word of the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    row = next;
  }
  return row[b.length];
}

/** "Heniken" is "Heineken"; short words are most of Vietnamese and have to be the same. */
function alike(a: string, b: string): boolean {
  if (a === b) return true;
  const length = Math.min(a.length, b.length);
  if (length < 5 || /\d/.test(a + b)) return false;
  return distance(a, b) <= (length < 7 ? 1 : 2);
}

/** A name that lies within the other one counts only with a word that says something. */
const TELLING_LENGTH = 4;

/** Items that may be what a bill calls `name`, the closest first. */
export function similarGoods(
  name: string,
  items: SaleItem[],
  max = 3,
): SaleItem[] {
  const wanted = words(name);
  if (wanted.length === 0) return [];
  return items
    .flatMap((item) => {
      const own = words(item.name);
      const common = own.filter((word) => wanted.some((w) => alike(w, word)));
      const within =
        common.length === Math.min(own.length, wanted.length) &&
        common.some((word) => word.length >= TELLING_LENGTH);
      const score = (2 * common.length) / (own.length + wanted.length || 1);
      return score >= 0.5 || within ? [{ item, score }] : [];
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map(({ item }) => item);
}

// ---------------------------------------------------------------- What a form sends

const MAX_LINKS = 100;

/** The choices that an income form sends with it, or null when they make no sense. */
export function parseSaleLinks(json: string): SaleLink[] | null {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!Array.isArray(raw) || raw.length > MAX_LINKS) return null;
  const links = new Map<string, SaleLink>();
  for (const value of raw) {
    const link = (value ?? {}) as Record<string, unknown>;
    const name =
      typeof link.name === "string" ? link.name.trim().slice(0, 200) : "";
    const unit =
      typeof link.unit === "string" ? link.unit.trim().slice(0, 20) : "";
    const item_id = link.item_id ?? null;
    const quantity = item_id === null ? 1 : Number(link.quantity);
    if (
      !name ||
      (item_id !== null && !/^[0-9a-f-]{36}$/i.test(String(item_id))) ||
      !(quantity > 0 && quantity <= 100_000)
    ) {
      return null;
    }
    const key = itemKey(name, unit);
    links.set(key, {
      key,
      name,
      unit,
      item_id: item_id === null ? null : String(item_id),
      quantity: round3(quantity),
    });
  }
  return [...links.values()];
}

/** The remembered choices with newer ones over them. */
export const withLinks = (links: SaleLink[], newer: SaleLink[]): SaleLink[] => [
  ...links.filter(({ key }) => newer.every((link) => link.key !== key)),
  ...newer,
];
