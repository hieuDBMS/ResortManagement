import type { SentItem } from "@/lib/finance/amount-draft";
import { goodsOf, itemKey, type LineItem } from "@/lib/finance/items";
import { RESTAURANT_SOURCE, ROOM_SOURCE } from "@/lib/finance/sources";
import type { SoldTotal } from "@/lib/finance/types";
import { matches, searchText, searchWords } from "@/lib/menu/search";
import type { Dish } from "@/lib/menu/types";

/**
 * What helps to write down the items of an income (FR-F25): dishes and prices that are
 * known already, an example for each source, and a description when none is typed.
 */

/** Something with a name and a price that can fill in a line at one tap. */
export type KnownItem = Pick<LineItem, "name" | "unit" | "unit_price">;

/**
 * The restaurant's menu, then what else was sold in the incomes given, the latest first:
 * rooms, a kilo of shrimp. The menu's price wins over the one on an old bill.
 */
export function knownItems(
  dishes: Dish[],
  incomes: Array<{ items: LineItem[] }>,
): KnownItem[] {
  const known = new Map<string, KnownItem>();
  const add = ({ name, unit, unit_price }: KnownItem) => {
    const key = itemKey(name);
    if (!known.has(key)) known.set(key, { name, unit, unit_price });
  };
  for (const { name, price } of dishes) {
    add({ name, unit: "", unit_price: price });
  }
  for (const { items } of incomes) goodsOf(items).forEach(add);
  return [...known.values()];
}

/** What was sold by the kilo, and what one of them brought, to a đồng; null while nothing was. */
export function soldByWeight(
  sold: Pick<SoldTotal, "unit" | "quantity" | "amount">[],
): { kg: number; average: number | null } {
  // A price below zero is a discount, whatever its unit says.
  const weighed = sold.filter(
    ({ unit, amount }) => searchText(unit) === "kg" && amount > 0,
  );
  const sum = (of: "quantity" | "amount") =>
    weighed.reduce((all, row) => all + row[of], 0);
  const kg = Math.round(sum("quantity") * 100) / 100;
  return { kg, average: kg > 0 ? Math.round(sum("amount") / kg) : null };
}

const MAX_SUGGESTIONS = 6;

/** "ca lang" finds "Cá lăng kho tộ" and "Lẩu cá lăng"; names that start so come first. */
export function suggestItems(known: KnownItem[], typed: string): KnownItem[] {
  const words = searchWords(typed);
  if (words.length === 0) return [];
  const start = words.join(" ");
  const found = known.flatMap((item) => {
    const text = searchText(item.name);
    return matches(text, words)
      ? [{ item, first: text.startsWith(start) }]
      : [];
  });
  return [...found.filter((f) => f.first), ...found.filter((f) => !f.first)]
    .slice(0, MAX_SUGGESTIONS)
    .map((f) => f.item);
}

/**
 * Names read from a photo, with their accents put right: "Banh canh gà" is the known
 * "Bánh canh gà" when it costs the same too. Any other name stays as it was read.
 */
export function withKnownNames(
  items: SentItem[],
  known: KnownItem[],
): SentItem[] {
  const alike = (item: Pick<SentItem, "name" | "unit_price">) =>
    `${searchWords(item.name).join(" ")}\n${item.unit_price}`;
  const names = new Set(known.map((item) => itemKey(item.name)));
  /** Null when two known names differ only in their accents. */
  const right = new Map<string, string | null>();
  for (const item of known) {
    right.set(alike(item), right.has(alike(item)) ? null : item.name);
  }
  return items.map((item) => ({
    ...item,
    name: names.has(itemKey(item.name))
      ? item.name
      : (right.get(alike(item)) ?? item.name),
  }));
}

/**
 * The dishes named in an older description, "Ghi chú: nước suối x3, cá kho" (FR-F11), to
 * start its list with. Their prices were never written down: a dish that is known gets
 * its usual one, the others wait for theirs.
 */
export function itemsOfNote(
  description: string,
  known: KnownItem[],
): SentItem[] {
  const note = /(?:^|· )Ghi chú: (.+?)(?= · |$)/.exec(description)?.[1];
  if (!note) return [];
  const prices = new Map(known.map((item) => [itemKey(item.name), item]));
  return note.split(", ").map((text) => {
    const [, name, count = "1"] = /^(.+?)(?: x([\d.,]+))?$/.exec(text)!;
    const usual = prices.get(itemKey(name));
    return {
      name: capitalize(name),
      quantity: Number(count.replaceAll(".", "").replace(",", ".")) || null,
      unit: usual?.unit ?? "",
      unit_price: usual?.unit_price ?? null,
    };
  });
}

/** What the empty line of a list shows, so that it is clear what belongs there. */
export function saleExample(source: string): { name: string; unit: string } {
  if (source === ROOM_SOURCE) return { name: "Phòng VIP 2", unit: "đêm" };
  const produce = /^Bán (.+)$/.exec(source)?.[1];
  return produce
    ? { name: capitalize(produce), unit: "kg" }
    : { name: "Cá lăng kho tộ", unit: "phần" };
}

/** Every restaurant bill gets the same wording (FR-F11). */
export const RESTAURANT_BILL = "Thanh toán hóa đơn nhà hàng";

const NAMES_SHOWN = 3;

/** What an income says when nobody describes it: its list tells the rest. */
export function describeSale(source: string, items: LineItem[]): string {
  if (source === RESTAURANT_SOURCE) return RESTAURANT_BILL;
  const names = [...new Set(goodsOf(items).map(({ name }) => name))];
  const more = names.length - NAMES_SHOWN;
  return (
    names.slice(0, NAMES_SHOWN).join(", ") +
    (more > 0 ? ` và ${more} món khác` : "")
  );
}

/** "lưu trú thêm giờ" → "Lưu trú thêm giờ"; the rest stays as written. */
export const capitalize = (text: string): string =>
  text.charAt(0).toLocaleUpperCase("vi-VN") + text.slice(1);
