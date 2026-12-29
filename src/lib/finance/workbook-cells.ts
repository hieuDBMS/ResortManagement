import type {
  Cell,
  FileContent,
  Row,
  SheetOptions,
} from "write-excel-file/node";

import type { SheetChart } from "@/lib/finance/workbook-chart";
import type { SheetLinks } from "@/lib/finance/workbook-links";
import { percentChange } from "@/lib/format";

/** The cells and colours that every sheet of the finance report is made of (FR-D08). */

export type ReportSheet = SheetOptions<FileContent> & {
  sheet: string;
  data: Row[];
  columns: Array<{ width: number }>;
  chart?: SheetChart;
  /** Filled in by `finished`, from the cells made with `link`. */
  links?: SheetLinks;
};

export type Style = {
  fontWeight?: "bold";
  backgroundColor?: string;
  textColor?: string;
  fontSize?: number;
  align?: "left" | "center" | "right";
  wrap?: boolean;
  alignVertical?: "top" | "center" | "bottom";
  columnSpan?: number;
  bottomBorderStyle?: "thin";
  bottomBorderColor?: string;
};

export const INCOME = "#2A78D6";
export const EXPENSE = "#EB6834";
export const INK = "#1F2937";
export const GRAY = "#6B7280";

export const MONEY = '#,##0;[Red]-#,##0;"–"';
export const RESULT_MONEY = '"Lãi "#,##0;"Lỗ "#,##0;"–"';
export const CHANGE = '+#,##0;-#,##0;"–"';
export const PERCENT = "0.0%";
export const CHANGE_PERCENT = "+0.0%;-0.0%;0.0%";

export const HEAD: Style = {
  fontWeight: "bold",
  backgroundColor: INK,
  textColor: "#FFFFFF",
  wrap: true,
  alignVertical: "center",
};
export const LINE: Style = {
  bottomBorderStyle: "thin",
  bottomBorderColor: "#E5E7EB",
};
export const TOTAL: Style = { fontWeight: "bold", backgroundColor: "#F3F4F6" };
export const INCOME_GROUP: Style = {
  fontWeight: "bold",
  backgroundColor: "#DCE9F9",
};
export const EXPENSE_GROUP: Style = {
  fontWeight: "bold",
  backgroundColor: "#FCE4DA",
};

// Characters XML does not allow would make Excel refuse the whole file.
const NOT_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;

/** Always text, so that "=1+1" in a description is never run as a formula. */
export const text = (
  value: string | null | undefined,
  style: Style = {},
): Cell => ({
  ...style,
  value: (value ?? "").replace(NOT_XML, ""),
  type: String,
});
export const number = (
  value: number,
  format: string,
  style: Style = {},
): Cell => ({
  align: "right",
  ...style,
  value,
  type: Number,
  format,
});
export const money = (value: number, style?: Style) =>
  number(value, MONEY, style);
/** Profit or loss in words (FR-D15). The cell still holds a number that can be added up. */
export const result = (net: number, style?: Style, shared = false) =>
  number(net, shared ? '#,##0;"Chi chung "#,##0' : RESULT_MONEY, style);
export const quantity = (value: number, style?: Style) => {
  const rounded = Math.round(value * 100) / 100;
  return number(
    rounded,
    Number.isInteger(rounded) ? "#,##0" : "#,##0.##",
    style,
  );
};
export const day = (value: string, style: Style = {}): Cell => ({
  align: "left",
  ...style,
  value: new Date(`${value}T00:00:00Z`),
  type: Date,
  format: "dd/mm/yyyy",
});
export const ratio = (
  value: number | null,
  format = PERCENT,
  style?: Style,
): Cell =>
  value === null
    ? text("–", { align: "right", ...style })
    : number(value, format, style);

/** The change in percent; without a base there is none, only something new. */
export const changeRatio = (
  current: number,
  previous: number,
  style?: Style,
) =>
  previous === 0 && current !== 0
    ? text("Mới", { align: "right", ...style })
    : ratio(percentChange(current, previous), CHANGE_PERCENT, style);

/** One cell across `count` columns. */
export const across = (cell: Cell, count: number): Row => [
  { ...(cell as object), columnSpan: count } as Cell,
  ...Array.from({ length: count - 1 }, () => null),
];

export const heading = (title: string, note: string): Row[] => [
  [text(title, { fontWeight: "bold", fontSize: 14, textColor: INK })],
  [text(note, { textColor: GRAY })],
];

/** "!" for names that end in numbers: the columns of amounts sit right. */
export const headRow = (names: string[]): Row =>
  names.map((name) =>
    name.startsWith("!")
      ? text(name.slice(1), { ...HEAD, align: "right" })
      : text(name, HEAD),
  );

export const widths = (...list: number[]) => list.map((width) => ({ width }));
export const sumOf = (rows: Array<{ amount: number }>) =>
  rows.reduce((sum, row) => sum + row.amount, 0);

export type Bars = NonNullable<ReportSheet["conditionalFormatting"]>;
export const bars = (
  column: number,
  from: number,
  to: number,
  color: string,
): Bars =>
  to > from
    ? [
        {
          cellRange: { from: { row: from, column }, to: { row: to, column } },
          dataBar: { color },
        },
      ]
    : [];

/** A cell that opens an address. */
export const link = (label: string, url: string, style: Style = {}): Cell =>
  ({
    ...(text(label, { textColor: INCOME, ...style }) as object),
    textDecoration: { underline: true },
    href: url,
  }) as Cell;

/** 1 → "A", 27 → "AA" */
export function columnName(column: number): string {
  const rest = Math.floor((column - 1) / 26);
  return (
    (rest > 0 ? columnName(rest) : "") +
    String.fromCharCode(65 + ((column - 1) % 26))
  );
}

/** What every sheet needs before it is written: room between columns, and its links. */
export function finished(sheet: ReportSheet): ReportSheet {
  const links: SheetLinks = [];
  const data = sheet.data.map((row, r) =>
    spaced(row).map((cell, c) => {
      const { href, ...rest } = (cell ?? {}) as { href?: string };
      if (!href) return cell;
      links.push({ cell: `${columnName(c + 1)}${r + 1}`, url: href });
      return rest as Cell;
    }),
  );
  return { ...sheet, data, ...(links.length > 0 ? { links } : {}) };
}

/** Text right after a number would touch it: the one ends where the other starts. */
const spaced = (row: Row): Row =>
  row.map((cell, i) => {
    const before = row[i - 1] as Style | null | undefined;
    const style = cell as Style | null;
    return style && before?.align === "right" && style.align !== "right"
      ? ({ ...style, align: "left", indent: 1 } as Cell)
      : cell;
  });
