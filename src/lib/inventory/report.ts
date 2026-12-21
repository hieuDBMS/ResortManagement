import type { Item, ReportRow, UsageRow } from "@/lib/inventory/types";
import { reasonLabel } from "@/lib/inventory/types";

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
