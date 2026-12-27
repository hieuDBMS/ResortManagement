import {
  formatDifference,
  formatStock,
  inLargestUnit,
  round3,
} from "@/lib/inventory/stock";
import type {
  Item,
  ReportRow,
  StockDocumentType,
  UsageRow,
} from "@/lib/inventory/types";
import { DOCUMENT_LABELS, reasonLabel } from "@/lib/inventory/types";

/** Figures of the stock report (FR-I09), for the screen and the Excel file. */

export type ReportLine = ReportRow & {
  name: string;
  sku: string;
  category: string;
  unit: string;
};

/** The rows with the names of their items, by category and name. */
export function reportLines(rows: ReportRow[], items: Item[]): ReportLine[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  return rows
    .map((row) => {
      const item = byId.get(row.item_id);
      return {
        ...row,
        name: item?.name ?? "—",
        sku: item?.sku ?? "",
        category: item?.category ?? "—",
        unit: item?.base_unit ?? "",
      };
    })
    .sort(
      (a, b) =>
        a.category.localeCompare(b.category, "vi") ||
        a.name.localeCompare(b.name, "vi"),
    );
}

/** Values only: quantities of different units cannot be added up. */
export function reportTotals(rows: ReportRow[]) {
  const sum = (
    key: "opening_value" | "in_value" | "out_value" | "closing_value",
  ) => rows.reduce((total, row) => total + row[key], 0);
  return {
    opening: sum("opening_value"),
    received: sum("in_value"),
    issued: sum("out_value"),
    closing: sum("closing_value"),
  };
}

/** Goods that came or went; moving them between warehouses is neither. */
export type StockMove = {
  item_id: string;
  date: string;
  type: StockDocumentType;
  reason: string | null;
  /** In the base unit, below zero for what went. */
  quantity: number;
};

/** An item in the report of one day or one week (FR-D12). */
export type StockLine = ReportLine & {
  /** "Bán hàng 8, Hư hỏng 1": why it came or went. */
  why: string;
  /** What is left in packs, "7 thùng 18 lon"; "" when that says no more. */
  packs: string;
  /** What was left every evening; null before the item came, and on days to come. */
  evenings: Array<number | null>;
};

export type PeriodStock = {
  /** The first day with anything in the stock; null when there never was. */
  start: string | null;
  days: string[];
  lines: StockLine[];
};

const NOTHING = {
  opening_quantity: 0,
  opening_value: 0,
  in_quantity: 0,
  in_value: 0,
  out_quantity: 0,
  out_value: 0,
  closing_quantity: 0,
  closing_value: 0,
};

/** Goods that are there without a price: their value is unknown, not nothing. */
export const isUnpriced = (row: ReportRow) =>
  row.closing_quantity > 0 && row.closing_value === 0;

/** "Mua hàng 360, Bán hàng 8, Kiểm kê −2" */
function whyMoved(moves: StockMove[]): string {
  const reasons = new Map<string, number>();
  for (const { type, reason, quantity } of moves) {
    const { short } = DOCUMENT_LABELS[type];
    const label =
      reason === "other" ? `${short} khác` : reasonLabel(type, reason) || short;
    reasons.set(label, round3((reasons.get(label) ?? 0) + quantity));
  }
  const count = DOCUMENT_LABELS.count.short;
  // As the columns beside it: what came, what went, what a count put right.
  const place = ([label, quantity]: [string, number]) =>
    label === count ? 2 : quantity > 0 ? 0 : 1;
  return [...reasons]
    .filter(([, quantity]) => quantity !== 0)
    .sort((a, b) => place(a) - place(b))
    .map(([label, quantity]) =>
      label === count
        ? `${label} ${formatDifference(quantity)}`
        : `${label} ${formatStock(Math.abs(quantity))}`,
    )
    .join(", ");
}

/**
 * The stock of a period, evening by evening. An item that has run out stays in the list:
 * that nothing is left of it is what a reader wants to know.
 */
export function periodStock({
  rows,
  before,
  items,
  moves,
  start,
  days,
  today,
}: {
  /** The stock report of the period. */
  rows: ReportRow[];
  /** The same from the first day to the end of the period: every item there ever was. */
  before: ReportRow[];
  items: Item[];
  moves: StockMove[];
  start: string | null;
  days: string[];
  today: string;
}): PeriodStock {
  const byId = new Map(items.map((item) => [item.id, item]));
  const listed = new Set(rows.map((row) => row.item_id));
  const gone = before
    .filter(
      ({ item_id }) => !listed.has(item_id) && byId.get(item_id)?.is_active,
    )
    .map(({ item_id }) => ({ ...NOTHING, item_id }));
  const cameBefore = new Set(
    before
      .filter((row) => {
        const now = rows.find(({ item_id }) => item_id === row.item_id);
        return row.in_quantity > (now?.in_quantity ?? 0);
      })
      .map(({ item_id }) => item_id),
  );
  return {
    start,
    days,
    lines: reportLines([...rows, ...gone], items).map((line) => {
      const own = moves.filter(({ item_id }) => item_id === line.item_id);
      const item = byId.get(line.item_id);
      let left = line.opening_quantity;
      let known = left !== 0 || cameBefore.has(line.item_id);
      return {
        ...line,
        why: whyMoved(own),
        packs: (item && inLargestUnit(line.closing_quantity, item)) ?? "",
        evenings: days.map((day) => {
          const moved = own.filter(({ date }) => date === day);
          known ||= moved.length > 0;
          left = round3(
            moved.reduce((sum, { quantity }) => sum + quantity, left),
          );
          return known && day <= today ? left : null;
        }),
      };
    }),
  };
}

type Bar = { label: string; value: number };

function ranked(bars: Map<string, number>): Bar[] {
  return [...bars]
    .map(([label, value]) => ({ label, value }))
    .filter(({ value }) => value > 0)
    .sort((a, b) => b.value - a.value);
}

/** Goods used per department; what was lost or broken by its reason. */
export function usageBars(usage: UsageRow[]): Bar[] {
  const bars = new Map<string, number>();
  for (const { reason, department, value } of usage) {
    const label =
      reason === "use" ? (department ?? "—") : reasonLabel("issue", reason);
    bars.set(label, (bars.get(label) ?? 0) + value);
  }
  return ranked(bars);
}

export function closingByCategory(lines: ReportLine[]): Bar[] {
  const bars = new Map<string, number>();
  for (const line of lines) {
    bars.set(
      line.category,
      (bars.get(line.category) ?? 0) + line.closing_value,
    );
  }
  return ranked(bars);
}
