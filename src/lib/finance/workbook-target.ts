import type { Cell, Row } from "write-excel-file/node";

import { dayTitle } from "@/lib/finance/period-sheet";
import { monthPeriod } from "@/lib/finance/period";
import type { ReportRange } from "@/lib/finance/range";
import {
  gapOf,
  leftOf,
  reachedOf,
  type RevenueTarget,
  type TargetRow,
} from "@/lib/finance/target";
import {
  across,
  bars,
  EXPENSE,
  GRAY,
  HEAD,
  heading,
  headRow,
  INCOME,
  LINE,
  money,
  number,
  PERCENT,
  ratio,
  text,
  TOTAL,
  widths,
  type Bars,
  type ReportSheet,
  type Style,
} from "@/lib/finance/workbook-cells";

/** The revenue target in the Excel file (FR-D17): what is left after the expenses, against the pay. */

/** Of the first sheet, and of the sheet of its own; with the letters that a line of text has there. */
const FIRST = { columns: 5, room: 105 };
const OWN = { columns: 7, room: 138 };
/** Beside a text of several lines. */
const MIDDLE: Style = { ...LINE, alignVertical: "center" };
/** Over or short in words, as profit and loss are. The cell still holds a number. */
const GAP = '"Vượt "#,##0;"Thiếu "#,##0;"Vừa đủ"';
const LEFT = '#,##0;"Lỗ "#,##0;0';
const PLAIN = "#,##0";

/**
 * Text over several columns. Excel never makes a row higher for it by itself, so a text
 * longer than the room there (in characters) says how many lines it needs.
 */
const wrapped = (value: string, columns: number, room: number, style: Style) =>
  across(
    {
      ...(text(value, { ...style, wrap: true }) as object),
      ...(value.length > room
        ? { height: Math.ceil(value.length / room) * LINE_HEIGHT }
        : {}),
    } as Cell,
    columns,
  );
/** In points, of the 10 point font of the file. */
const LINE_HEIGHT = 13.5;

const note =
  ({ columns, room }: typeof FIRST) =>
  (value: string): Row =>
    wrapped(value, columns, room, { textColor: GRAY });

/** From what came in down to what is missing, read like a sum; a column for every period. */
function statement(rows: TargetRow[]): Row[] {
  const line = (name: string, cell: (row: TargetRow) => Cell, style = LINE) => [
    text(name, style),
    ...rows.map(cell),
  ];
  const strong: Style = { ...LINE, fontWeight: "bold" };
  return [
    headRow([
      "Mục tiêu doanh thu theo lương",
      ...rows.map(({ name }) => `!${name}`),
    ]),
    line("Đã thu", (r) =>
      number(r.income, PLAIN, { ...LINE, textColor: INCOME }),
    ),
    line("Đã chi", (r) =>
      number(r.spent, PLAIN, { ...LINE, textColor: EXPENSE }),
    ),
    line("Còn lại (thu − chi)", (r) => number(leftOf(r), LEFT, strong), strong),
    line("Lương phải trả", (r) => number(r.pay, PLAIN, LINE)),
    line("Vượt / thiếu", (r) => number(gapOf(r), GAP, TOTAL), TOTAL),
    line("Đạt", (r) => ratio(reachedOf(r), PERCENT, TOTAL), TOTAL),
  ];
}

/** In the first sheet; nothing where no target is known. */
export const targetRows = (target: RevenueTarget | null): Row[] =>
  target === null
    ? []
    : [[], ...statement(target.rows), ...target.notes.map(note(FIRST))];

/** A month or a day in the sheet of its own. `left` can be of more than that day. */
const wideRow = (
  name: string,
  { income, spent }: Pick<TargetRow, "income" | "spent">,
  left: number,
  pay: number,
): Row => {
  const row: TargetRow = { name, income: left, spent: 0, pay };
  return [
    text(name, LINE),
    money(income, { ...LINE, textColor: INCOME }),
    money(spent, { ...LINE, textColor: EXPENSE }),
    number(left, LEFT, LINE),
    money(pay, LINE),
    number(gapOf(row), GAP, { ...LINE, fontWeight: "bold" }),
    ratio(reachedOf(row), PERCENT, LINE),
  ];
};
const wideHead = (name: string, left: string) =>
  headRow([
    name,
    "!Thu",
    "!Chi",
    `!${left}`,
    "!Lương phải trả",
    "!Vượt / thiếu",
    "!Đạt",
  ]);

/** A sheet of its own: every month, every person's pay, and how each day came closer. */
export function targetSheet(
  target: RevenueTarget,
  range: ReportRange,
): ReportSheet {
  const { rows, months, days, pay, notes } = target;
  const data: Row[] = [
    ...heading(
      "Mục tiêu doanh thu theo lương",
      `${range.label}. Thu trừ chi, phần còn lại phải đủ trả lương nhân viên resort. Đơn vị: đồng.`,
    ),
    [],
    ...statement(rows),
    ...notes.map(note(OWN)),
  ];
  const formatting: Bars = [];

  if (months.length > 0) {
    data.push([], wideHead("Từng tháng", "Còn lại (thu − chi)"));
    data.push(
      ...months.map((row) => wideRow(row.name, row, leftOf(row), row.pay)),
    );
  }

  for (const { month, amount, people } of pay) {
    data.push(
      [],
      [
        ...headRow([
          `Lương ${monthPeriod(month).label.toLowerCase()}`,
          "!Lương",
        ]),
        ...across(text("Cách tính", HEAD), OWN.columns - 2),
      ],
      ...people.map((person): Row => [
        text(person.name, MIDDLE),
        person.amount === null
          ? text("Chưa tính", { ...MIDDLE, align: "right" })
          : money(person.amount, MIDDLE),
        ...wrapped(person.detail.join(" · "), OWN.columns - 2, 88, MIDDLE),
      ]),
      [
        text(`Cộng ${people.length} người`, TOTAL),
        money(amount, TOTAL),
        ...across(text("", TOTAL), OWN.columns - 2),
      ],
    );
  }

  if (days.length > 0) {
    data.push([], wideHead("Từng ngày", "Còn lại từ đầu tháng"));
    const first = data.length + 1;
    data.push(
      ...days.map((day) =>
        wideRow(dayTitle(day.date), day, day.left, rows[0].pay),
      ),
    );
    formatting.push(...bars(7, first, data.length, "#9DC3F0"));
  }

  return {
    sheet: "Mục tiêu doanh thu",
    data,
    columns: widths(34, 20, 20, 24, 18, 22, 12),
    showGridLines: false,
    // The library refuses an empty list.
    ...(formatting.length > 0 ? { conditionalFormatting: formatting } : {}),
  };
}
