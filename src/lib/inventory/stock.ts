import type { Labelled } from "@/lib/domain";
import type {
  Balance,
  Item,
  ItemUnit,
  Lot,
  StockData,
} from "@/lib/inventory/types";

/** What the screens work out from the stock: levels, expiry, units. */

/** Goods that expire within this many days are pointed out (FR-I07). */
export const EXPIRY_WARNING_DAYS = 30;

const MAX_QUANTITY = 1_000_000;

const quantityFormat = new Intl.NumberFormat("vi-VN", {
  maximumFractionDigits: 3,
});

/** Three decimals, as in the database: 0.1 + 0.2 is 0.3 here. */
export const round3 = (value: number) => Math.round(value * 1000) / 1000;

/** 12.5, "kg" → "12,5 kg" */
export const formatStock = (quantity: number, unit = ""): string =>
  `${quantityFormat.format(quantity)} ${unit}`.trim();

/** "+3 lon" or "−3 lon"; 0 has no sign. */
export const formatDifference = (quantity: number, unit = ""): string =>
  `${quantity > 0 ? "+" : quantity < 0 ? "−" : ""}${formatStock(Math.abs(quantity), unit)}`;

/** "1,5" or "1.5" → 1.5; null unless 0 or more with at most `decimals`. */
export function parseStockQuantity(value: string, decimals = 3): number | null {
  const text = value.trim().replace(",", ".");
  if (!new RegExp(`^\\d+(\\.\\d{1,${decimals}})?$`).test(text)) return null;
  const quantity = Number(text);
  return quantity <= MAX_QUANTITY ? quantity : null;
}

/** How a quantity is shown in an input: 1.5 → "1,5". */
export const quantityInput = (value: number) => String(value).replace(".", ",");

export type Units = Pick<Item, "base_unit" | "units">;

/** All units of an item, the base unit first. */
export const unitsOf = (item: Units): ItemUnit[] => [
  { name: item.base_unit, factor: 1 },
  ...item.units,
];

export const factorOf = (item: Units, unit: string): number =>
  unitsOf(item).find((u) => u.name.toLowerCase() === unit.toLowerCase())
    ?.factor ?? 1;

/** 50 lon with 24 to a "thùng" → "2 thùng 2 lon"; null when it says no more. */
export function inLargestUnit(quantity: number, item: Units): string | null {
  const largest = [...item.units].sort((a, b) => b.factor - a.factor)[0];
  if (!largest || largest.factor <= 1 || quantity < largest.factor) return null;
  const whole = Math.floor(round3(quantity / largest.factor));
  const rest = round3(quantity - whole * largest.factor);
  return [
    formatStock(whole, largest.name),
    rest > 0 ? formatStock(rest, item.base_unit) : "",
  ]
    .join(" ")
    .trim();
}

export type StockLevel = "ok" | "low" | "out";
export type ExpiryState = "expired" | "soon";

export type StockRow = {
  item: Item;
  /** In the chosen warehouse, or everywhere. */
  quantity: number;
  value: number;
  averageCost: number | null;
  /** In all warehouses: the minimum is for all of them together. */
  total: number;
  level: StockLevel;
  /** Below its minimum, so it has to be bought. */
  short: boolean;
  /** In every warehouse, whichever is chosen. */
  balances: Balance[];
  /** In the chosen warehouse; the first to expire comes first. */
  lots: Lot[];
  expiry: ExpiryState | null;
};

export function daysUntil(date: string, today: string): number {
  return Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
      86_400_000,
  );
}

export function expiryState(
  date: string | null,
  today: string,
): ExpiryState | null {
  if (!date) return null;
  const days = daysUntil(date, today);
  if (days < 0) return "expired";
  return days <= EXPIRY_WARNING_DAYS ? "soon" : null;
}

/** "Hết hạn 3 ngày trước", "Hết hạn hôm nay", "Còn 12 ngày". */
export function expiryText(date: string, today: string): string {
  const days = daysUntil(date, today);
  if (days < 0) return `Hết hạn ${-days} ngày trước`;
  return days === 0 ? "Hết hạn hôm nay" : `Còn ${days} ngày`;
}

function groupBy<T extends { item_id: string }>(rows: T[]) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.item_id);
    if (group) group.push(row);
    else groups.set(row.item_id, [row]);
  }
  return groups;
}

const sum = (rows: Balance[], key: "quantity" | "value") =>
  rows.reduce((total, row) => total + row[key], 0);

/**
 * One row per item in use or still in stock. With a warehouse, only what lies
 * there; whether an item is short always depends on all warehouses.
 */
export function stockRows(
  { items, balances, lots }: StockData,
  today: string,
  warehouse?: string,
): StockRow[] {
  const balancesOf = groupBy(balances);
  const lotsOf = groupBy(lots);
  const here = (row: { warehouse_id: string }) =>
    !warehouse || row.warehouse_id === warehouse;

  return items.flatMap((item): StockRow[] => {
    const all = balancesOf.get(item.id) ?? [];
    const shown = all.filter(here);
    const total = round3(sum(all, "quantity"));
    const quantity = round3(sum(shown, "quantity"));
    if (quantity === 0 && (warehouse || !item.is_active)) return [];
    const value = sum(shown, "value");
    const ownLots = (lotsOf.get(item.id) ?? [])
      .filter(here)
      .sort((a, b) =>
        (a.expiry_date ?? "9999").localeCompare(b.expiry_date ?? "9999"),
      );
    const short =
      item.is_active && item.min_stock > 0 && total < item.min_stock;
    return [
      {
        item,
        quantity,
        value,
        averageCost: quantity > 0 ? value / quantity : null,
        total,
        level: total <= 0 ? "out" : short ? "low" : "ok",
        short,
        balances: all,
        lots: ownLots,
        expiry: expiryState(ownLots[0]?.expiry_date ?? null, today),
      },
    ];
  });
}

/** The state of a row in words; what has to be done comes first. */
export function stockStatus(row: StockRow): Labelled {
  if (row.expiry === "expired") {
    return { label: "Có hàng hết hạn", tone: "critical" };
  }
  if (row.level === "out") {
    return row.short
      ? { label: "Hết hàng", tone: "critical" }
      : { label: "Chưa có hàng", tone: "neutral" };
  }
  if (row.level === "low") return { label: "Sắp hết", tone: "warning" };
  if (row.expiry === "soon") return { label: "Sắp hết hạn", tone: "serious" };
  return { label: "Đủ hàng", tone: "good" };
}

/** Lower case without accents, so "nuoc suoi" finds "Nước suối". */
export const searchText = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();

/** True when every word of `query` is in the text. */
export function matchesSearch(text: string, query: string): boolean {
  const haystack = searchText(text);
  return searchText(query)
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}
