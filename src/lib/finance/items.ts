import { formatUnitPrice } from "@/lib/format";

/**
 * What was bought with an expense (FR-E06) or sold with an income (FR-F25), each item
 * with its price (ADR 0006, ADR 0024). A record either lists its items, and its
 * amount is their total, or has no items and only an amount. The database checks
 * the same rule.
 */
export type LineItem = {
  name: string;
  quantity: number;
  /** "kg", "con", "chai"; "" when not given. */
  unit: string;
  /**
   * VND, negative for a discount. Has decimals when only the line total is a
   * round number: 6 for 190.000 is 31.666,666667 each (FR-E07).
   */
  unit_price: number;
};

export const MAX_ITEMS = 100;
export const MAX_QUANTITY = 100_000;
const MAX_PRICE = 100_000_000_000;

/**
 * Quantity × price in whole VND. Quantities have at most two decimals, so
 * this is computed in hundredths: 1.15 × 10 would otherwise not round like
 * it does in the database.
 */
export function itemAmount({
  quantity,
  unit_price,
}: Pick<LineItem, "quantity" | "unit_price">): number {
  const amount = Math.round(
    (Math.round(quantity * 100) * Math.abs(unit_price)) / 100,
  );
  return unit_price < 0 ? -amount : amount;
}

/** Six decimals: quantity × price gives the exact total up to MAX_QUANTITY. */
const roundPrice = (price: number) => Math.round(price * 1e6) / 1e6;

/** Price of one when the line total is known. */
export const priceFromAmount = (amount: number, quantity: number): number =>
  roundPrice(amount / quantity);

export const itemsTotal = (items: LineItem[]): number =>
  items.reduce((sum, item) => sum + itemAmount(item), 0);

/** "1,5" or "1.5" → 1.5; null unless above 0 with at most two decimals. */
export function parseQuantity(value: string): number | null {
  const text = value.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const quantity = Number(text);
  return quantity > 0 && quantity <= MAX_QUANTITY ? quantity : null;
}

/** "2 con", "1,5 kg" or just "2". */
export const formatQuantity = ({
  quantity,
  unit,
}: Pick<LineItem, "quantity" | "unit">): string =>
  `${quantity.toLocaleString("vi-VN")} ${unit}`.trim();

/** "3 × 15.000 ₫", "1,5 kg × 180.000 ₫": what the line total is made of. */
export const formatPriceLine = (item: Omit<LineItem, "name">): string =>
  // One discount is its total.
  item.unit_price < 0 && item.quantity === 1
    ? ""
    : `${formatQuantity(item)} × ${formatUnitPrice(item.unit_price)}`;

/** The same item only with the same name, accents included, and the same unit. */
export const itemKey = (name: string, unit = ""): string =>
  [name, unit]
    .map((text) => text.normalize("NFC").trim().toLocaleLowerCase("vi"))
    .join("\n");

/** The items without the discounts: what a person counts. */
export const goodsOf = (items: LineItem[]): LineItem[] =>
  items.filter((item) => item.unit_price >= 0);

/** Checks the items sent by the income or expense form (a JSON list). */
export function parseItems(
  json: string,
):
  | { items: LineItem[]; error?: undefined }
  | { items?: undefined; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    raw = null;
  }
  if (!Array.isArray(raw) || raw.length === 0) {
    return { error: "Nhập ít nhất một món, hoặc chọn chỉ ghi tổng tiền." };
  }
  if (raw.length > MAX_ITEMS) return { error: `Tối đa ${MAX_ITEMS} món.` };

  const items: LineItem[] = [];
  for (const [index, value] of raw.entries()) {
    const item = (value ?? {}) as Record<string, unknown>;
    const name = typeof item.name === "string" ? item.name.trim() : "";
    const unit = typeof item.unit === "string" ? item.unit.trim() : "";
    const price = item.unit_price;
    const quantity =
      typeof item.quantity === "number"
        ? parseQuantity(String(item.quantity))
        : null;
    const row = name ? `"${name}"` : `Dòng ${index + 1}`;
    if (!name) return { error: `${row}: nhập tên món.` };
    if (quantity === null) {
      return { error: `${row}: số lượng phải lớn hơn 0, tối đa 2 số lẻ.` };
    }
    if (
      typeof price !== "number" ||
      !Number.isFinite(price) ||
      Math.abs(price) > MAX_PRICE
    ) {
      return { error: `${row}: nhập đơn giá.` };
    }
    items.push({
      name: name.slice(0, 200),
      quantity,
      unit: unit.slice(0, 20),
      unit_price: roundPrice(price),
    });
  }
  return { items };
}
