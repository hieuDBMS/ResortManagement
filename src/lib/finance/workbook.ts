import type {
  Cell,
  FileContent,
  Row,
  SheetOptions,
} from "write-excel-file/node";

import { WEEKDAYS, weekdayOf } from "@/lib/calendar";
import { EXPENSE_STATUS } from "@/lib/domain";
import {
  costRatios,
  itemTotals,
  leftOutNote,
  soldBySource,
  withPrices,
} from "@/lib/finance/analysis";
import { weekdayIncome } from "@/lib/finance/day-book";
import { goodsOf, itemAmount, type LineItem } from "@/lib/finance/items";
import type { Period } from "@/lib/finance/period";
import {
  addDays,
  daysBetween,
  monthsOf,
  type Comparison,
  type ReportRange,
} from "@/lib/finance/range";
import {
  breakdown,
  byAccount,
  inRange,
  totals,
  type BreakdownRow,
  type MatrixRow,
} from "@/lib/finance/report";
import type { FinanceReport } from "@/lib/finance/report-data";
import type {
  AccountBalance,
  ExpenseRow,
  FinanceEntry,
  SoldItems,
  SoldTotal,
} from "@/lib/finance/types";
import type { SheetChart } from "@/lib/finance/workbook-chart";
import { formatDate, formatVND, percentChange } from "@/lib/format";

/**
 * The Excel file of the finance report (FR-D08). Amounts and dates are real
 * numbers and dates, so the accountant can sum and filter them. Totals are
 * values, not formulas: the preview of a phone shows a formula as empty.
 */

export type ReportSheet = SheetOptions<FileContent> & {
  sheet: string;
  data: Row[];
  columns: Array<{ width: number }>;
  chart?: SheetChart;
};

export type WorkbookInput = {
  range: ReportRange;
  comparison: Comparison;
  today: string;
  report: Pick<
    FinanceReport,
    | "entries"
    | "sides"
    | "lastDay"
    | "current"
    | "capital"
    | "compared"
    | "later"
    | "averageIncome"
    | "unit"
    | "series"
    | "begun"
    | "insights"
    | "incomeBy"
    | "expenseBy"
    | "matrix"
    | "steadyDays"
    | "leftOut"
  >;
  /** Every expense dated in the period, paid or not. */
  expenses: ExpenseRow[];
  /** The same of the period compared with; null without one. */
  earlier: ExpenseRow[] | null;
  /** What was sold with each income of the period (FR-F25). */
  sold: SoldItems;
  /** The same added up, to today, and in the period compared with. */
  soldTotals: { now: SoldTotal[]; before: SoldTotal[] | null };
  balances: AccountBalance[];
};

type Style = {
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

const INCOME = "#2A78D6";
const EXPENSE = "#EB6834";
const INK = "#1F2937";
const GRAY = "#6B7280";

const MONEY = '#,##0;[Red]-#,##0;"–"';
const CHANGE = '+#,##0;-#,##0;"–"';
const PERCENT = "0.0%";
const CHANGE_PERCENT = "+0.0%;-0.0%;0.0%";

const HEAD: Style = {
  fontWeight: "bold",
  backgroundColor: INK,
  textColor: "#FFFFFF",
  wrap: true,
  alignVertical: "center",
};
const LINE: Style = {
  bottomBorderStyle: "thin",
  bottomBorderColor: "#E5E7EB",
};
const TOTAL: Style = { fontWeight: "bold", backgroundColor: "#F3F4F6" };
const INCOME_GROUP: Style = {
  fontWeight: "bold",
  backgroundColor: "#DCE9F9",
};
const EXPENSE_GROUP: Style = {
  fontWeight: "bold",
  backgroundColor: "#FCE4DA",
};

// Characters XML does not allow would make Excel refuse the whole file.
const NOT_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;

/** Always text, so that "=1+1" in a description is never run as a formula. */
const text = (value: string | null | undefined, style: Style = {}): Cell => ({
  ...style,
  value: (value ?? "").replace(NOT_XML, ""),
  type: String,
});
const number = (value: number, format: string, style: Style = {}): Cell => ({
  align: "right",
  ...style,
  value,
  type: Number,
  format,
});
const money = (value: number, style?: Style) => number(value, MONEY, style);
const quantity = (value: number, style?: Style) => {
  const rounded = Math.round(value * 100) / 100;
  return number(
    rounded,
    Number.isInteger(rounded) ? "#,##0" : "#,##0.##",
    style,
  );
};
const day = (value: string, style: Style = {}): Cell => ({
  align: "left",
  ...style,
  value: new Date(`${value}T00:00:00Z`),
  type: Date,
  format: "dd/mm/yyyy",
});
const ratio = (value: number | null, format = PERCENT, style?: Style) =>
  value === null
    ? text("–", { align: "right", ...style })
    : number(value, format, style);

/** The change in percent; without a base there is none, only something new. */
const changeRatio = (current: number, previous: number, style?: Style) =>
  previous === 0 && current !== 0
    ? text("Mới", { align: "right", ...style })
    : ratio(percentChange(current, previous), CHANGE_PERCENT, style);

/** One cell across `count` columns. */
const across = (cell: Cell, count: number): Row => [
  { ...(cell as object), columnSpan: count } as Cell,
  ...Array.from({ length: count - 1 }, () => null),
];

const heading = (title: string, note: string): Row[] => [
  [text(title, { fontWeight: "bold", fontSize: 14, textColor: INK })],
  [text(note, { textColor: GRAY })],
];

/** "!" for names that end in numbers: the columns of amounts sit right. */
const headRow = (names: string[]): Row =>
  names.map((name) =>
    name.startsWith("!")
      ? text(name.slice(1), { ...HEAD, align: "right" })
      : text(name, HEAD),
  );

const widths = (...list: number[]) => list.map((width) => ({ width }));
const sumOf = (rows: Array<{ amount: number }>) =>
  rows.reduce((sum, row) => sum + row.amount, 0);

type Bars = NonNullable<ReportSheet["conditionalFormatting"]>;
const bars = (column: number, from: number, to: number, color: string): Bars =>
  to > from
    ? [
        {
          cellRange: { from: { row: from, column }, to: { row: to, column } },
          dataBar: { color },
        },
      ]
    : [];

/** Every sheet of the file, most important first. */
export function reportSheets(input: WorkbookInput): ReportSheet[] {
  const { range, report, expenses, sold } = input;
  const bought = new Map(expenses.map((row) => [row.id, row]));
  const incomes = report.entries.filter((e) => e.kind === "income");
  const paid = report.entries.filter((e) => e.kind === "expense");
  const unpaid = expenses
    .filter(
      (row) =>
        !row.void_reason &&
        ["draft", "pending_approval", "approved"].includes(row.status),
    )
    .sort((a, b) => a.expense_date.localeCompare(b.expense_date));
  const soldItems = itemsSheet(
    "Món đã bán",
    "Từng món đã bán",
    incomes,
    (id) => sold[id],
    [
      ["Nguồn thu", 24, (entry) => entry.category],
      ["Phương thức", 18, (entry) => entry.payment_method],
    ],
  );
  const boughtItems = itemsSheet(
    "Món đã mua",
    "Từng món đã mua",
    paid,
    (id) => bought.get(id)?.items,
    [
      ["Nhà cung cấp", 26, (entry) => bought.get(entry.id)?.supplier_name],
      ["Hạng mục", 24, (entry) => entry.category],
    ],
  );
  const deeper = deeperSheet(input);
  const months = monthsOf(range);

  const sheets = [
    overviewSheet(input),
    matrixSheet(input),
    daySheet(input),
    analysisSheet(input, "income"),
    analysisSheet(input, "expense"),
    ...(deeper ? [deeper] : []),
    incomeSheet(range.label, incomes, sold),
    ...(soldItems ? [soldItems] : []),
    expenseSheet(range.label, paid, bought),
    ...(boughtItems ? [boughtItems] : []),
    ...(unpaid.length > 0 ? [unpaidSheet(range.label, unpaid)] : []),
    ...(months.length > 1
      ? months.flatMap((month) => {
          const rows = inRange(report.entries, month.from, month.to);
          return rows.length > 0 ? [monthSheet(month, rows, bought)] : [];
        })
      : []),
  ];
  return sheets.map((sheet) => ({ ...sheet, data: sheet.data.map(spaced) }));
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

/** Rows left free for the chart, a little more than its height. */
const CHART_ROWS = 19;

function overviewSheet({
  range,
  comparison,
  today,
  report: r,
  balances,
}: WorkbookInput): ReportSheet {
  const { current, compared } = r;
  const hasPrevious =
    compared && (compared.previous.income > 0 || compared.previous.expense > 0);
  const figure = (
    label: string,
    key: "income" | "expense" | "net",
    style: Style = LINE,
  ): Row => [
    text(label, style),
    money(current[key], style),
    ...(compared && hasPrevious
      ? [
          money(compared.previous[key], style),
          number(compared.current[key] - compared.previous[key], CHANGE, style),
          changeRatio(compared.current[key], compared.previous[key], style),
        ]
      : [text("", style), text("", style), text("", style)]),
  ];
  const only = (label: string, cell: Cell): Row => [
    text(label, LINE),
    cell,
    ...["", "", ""].map((value) => text(value, LINE)),
  ];
  const left = (net: number, income: number) =>
    income > 0 ? net / income : null;
  const open = balances.filter((a) => a.is_active || a.balance !== 0);

  const data: Row[] = [
    ...heading(
      `Báo cáo thu chi ${range.label}`,
      `Từ ${formatDate(range.from)} đến ${formatDate(range.to)}. Xuất ngày ${formatDate(today)}. Đơn vị: đồng.`,
    ),
    [],
    headRow([
      "Chỉ tiêu",
      "!Kỳ này",
      hasPrevious ? `!${sentence(compared.label)}` : "!",
      hasPrevious ? "!Tăng / giảm" : "!",
      hasPrevious ? "!%" : "!",
    ]),
    figure("Tổng thu", "income"),
    figure("Tổng chi", "expense"),
    figure("Còn lại (thu − chi)", "net", TOTAL),
    [
      text("Tỷ lệ còn lại / tổng thu", LINE),
      ratio(left(current.net, current.income), PERCENT, LINE),
      hasPrevious
        ? ratio(
            left(compared.previous.net, compared.previous.income),
            PERCENT,
            LINE,
          )
        : text("", LINE),
      text("", LINE),
      text("", LINE),
    ],
    ...(r.capital > 0
      ? [
          only(
            "Còn lại trước đầu tư tài sản",
            money(current.net + r.capital, LINE),
          ),
        ]
      : []),
    only("Thu trung bình mỗi ngày", money(Math.round(r.averageIncome), LINE)),
    only("Số khoản thu chi", number(r.entries.length, "#,##0", LINE)),
  ];
  const note = (value: string) =>
    data.push(across(text(value, { textColor: GRAY, wrap: true }), 5));
  if (comparison && hasPrevious) {
    note(
      `So sánh cùng số ngày: ${formatDate(comparison.from)} – ${formatDate(comparison.to)}.`,
    );
  } else if (compared) {
    note(`Chưa có số liệu ${compared.label} để so sánh.`);
  }
  if (r.later > 0) {
    note(
      `Kỳ này gồm ${r.later} khoản ghi sau hôm nay; các khoản đó không tính khi so sánh.`,
    );
  }

  data.push([], across(text("Điểm cần chú ý", HEAD), 5));
  for (const insight of r.insights) {
    data.push(across(text(`${insight.title}. ${insight.detail}`, LINE), 5));
  }

  // Nothing recorded: an empty chart and a list of zeros say nothing.
  const series = r.entries.length > 0 ? r.series.slice(0, r.begun) : [];
  const chartAt = data.length + 2;
  if (series.length > 1) {
    data.push(...Array.from({ length: CHART_ROWS }, () => []));
  }

  data.push(
    [],
    headRow([
      "Số dư quỹ hiện tại",
      "!Số dư",
      "!Thu trong kỳ",
      "!Chi trong kỳ",
      "!",
    ]),
  );
  const moved = byAccount(r.entries);
  for (const account of open) {
    const row = moved.get(account.id);
    data.push([
      text(account.name, LINE),
      money(account.balance, LINE),
      money(row?.in ?? 0, LINE),
      money(row?.out ?? 0, LINE),
      text("", LINE),
    ]);
  }
  data.push([
    text("Tổng các quỹ", TOTAL),
    money(
      open.reduce((sum, a) => sum + a.balance, 0),
      TOTAL,
    ),
    money(current.income, TOTAL),
    money(current.expense, TOTAL),
    text("", TOTAL),
  ]);

  if (series.length > 0) {
    data.push(
      [],
      headRow([`Thu chi theo ${r.unit}`, "!Thu", "!Chi", "!Chênh lệch", "!"]),
    );
  }
  const first = data.length + 1;
  for (const { label, values } of series) {
    data.push([
      text(label, LINE),
      money(values[0], LINE),
      money(values[1], LINE),
      money(values[0] - values[1], LINE),
      text("", LINE),
    ]);
  }

  return {
    sheet: "Tổng quan",
    data,
    columns: widths(34, 20, 22, 20, 12),
    showGridLines: false,
    ...(series.length > 1
      ? {
          chart: {
            title: `Thu và chi theo ${r.unit}`,
            anchor: { row: chartAt, column: 1 },
            width: 780,
            height: 310,
            rows: { from: first, to: first + series.length - 1 },
            labels: { column: "A", values: series.map((d) => d.label) },
            series: [
              {
                name: "Thu",
                color: INCOME.slice(1),
                column: "B",
                values: series.map((d) => d.values[0]),
              },
              {
                name: "Chi",
                color: EXPENSE.slice(1),
                column: "C",
                values: series.map((d) => d.values[1]),
              },
            ],
          },
        }
      : {}),
  };
}

const sentence = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1);

function matrixSheet({ range, report }: WorkbookInput): ReportSheet {
  const { matrix } = report;
  const { months } = matrix;
  const line = (row: MatrixRow, style: Style = LINE): Row => [
    text(row.label, style),
    ...row.values.map((value) => money(value, style)),
    money(row.total, { ...style, fontWeight: "bold" }),
  ];
  const group = (label: string, style: Style): Row =>
    [label, ...months, ""].map((value, i) => text(i ? "" : value, style));
  const left = (net: number, income: number) =>
    ratio(income > 0 ? net / income : null, PERCENT, LINE);
  const { income, expense, net } = matrix.totals;
  return {
    sheet: "Theo tháng",
    data: [
      ...heading(
        "Thu chi theo tháng",
        range.kind === "month"
          ? `${months.length} tháng, đến ${range.label.toLowerCase()}. Đơn vị: đồng.`
          : `${range.label}. Đơn vị: đồng.`,
      ),
      headRow(["Khoản mục", ...months.map((month) => `!${month}`), "!Tổng"]),
      group("Thu", INCOME_GROUP),
      ...matrix.income.map((row) => line(row)),
      line(income, TOTAL),
      group("Chi", EXPENSE_GROUP),
      ...matrix.expense.map((row) => line(row)),
      line(expense, TOTAL),
      ...(matrix.beforeCapital ? [line(matrix.beforeCapital)] : []),
      line(net, TOTAL),
      [
        text("Tỷ lệ còn lại / tổng thu", LINE),
        ...net.values.map((value, i) => left(value, income.values[i])),
        left(net.total, income.total),
      ],
    ],
    columns: widths(34, ...months.map(() => 16), 18),
    stickyRowsCount: 3,
    stickyColumnsCount: 1,
    orientation: "landscape",
    showGridLines: false,
  };
}

function daySheet({ range, report }: WorkbookInput): ReportSheet {
  const { entries } = report;
  const last = [report.lastDay, entries.at(-1)?.entry_date ?? ""].sort()[1];
  const perDay = new Map<string, FinanceEntry[]>();
  for (const entry of entries) {
    const rows = perDay.get(entry.entry_date);
    if (rows) rows.push(entry);
    else perDay.set(entry.entry_date, [entry]);
  }

  const data: Row[] = [
    ...heading("Thu chi theo ngày", `${range.label}. Đơn vị: đồng.`),
    headRow([
      "Ngày",
      "Thứ",
      "!Số khoản",
      "!Thu",
      "!Chi",
      "!Chênh lệch",
      "!Lũy kế",
    ]),
  ];
  const formatting: Bars = [];
  let sum = 0;
  for (const month of monthsOf({ from: range.from, to: last })) {
    const from = month.from < range.from ? range.from : month.from;
    const to = month.to > last ? last : month.to;
    const first = data.length + 1;
    for (let i = 0; i < daysBetween(from, to); i++) {
      const date = addDays(from, i);
      const rows = perDay.get(date) ?? [];
      const t = totals(rows);
      sum += t.net;
      data.push([
        day(date, LINE),
        text(WEEKDAYS[weekdayOf(date)], LINE),
        number(rows.length, '0;-0;"–"', LINE),
        money(t.income, LINE),
        money(t.expense, LINE),
        money(t.net, LINE),
        money(sum, LINE),
      ]);
    }
    formatting.push(
      ...bars(4, first, data.length, "#9DC3F0"),
      ...bars(5, first, data.length, "#F5B79E"),
    );
    const rows = inRange(entries, from, to);
    const t = totals(rows);
    data.push([
      ...across(text(`Cộng ${month.label.toLowerCase()}`, TOTAL), 2),
      number(rows.length, "#,##0", TOTAL),
      money(t.income, TOTAL),
      money(t.expense, TOTAL),
      money(t.net, TOTAL),
      money(sum, TOTAL),
    ]);
  }
  return {
    sheet: "Theo ngày",
    data,
    columns: widths(13, 7, 11, 18, 18, 18, 18),
    stickyRowsCount: 3,
    showGridLines: false,
    // The library refuses an empty list.
    ...(formatting.length > 0 ? { conditionalFormatting: formatting } : {}),
  };
}

function analysisSheet(
  { range, report, expenses, earlier }: WorkbookInput,
  kind: "income" | "expense",
): ReportSheet {
  const { entries, sides, compared, incomeBy, expenseBy } = report;
  const suppliers = new Map(
    [...(earlier ?? []), ...expenses].map((row) => [row.id, row.supplier_name]),
  );
  const by = (label: (e: FinanceEntry) => string | null) =>
    breakdown(entries, kind, label, sides);
  const sections: Array<[string, BreakdownRow[]]> =
    kind === "income"
      ? [
          ["Nguồn thu", incomeBy.category],
          ["Phương thức", incomeBy.method],
          ["Vào quỹ", by((e) => e.account)],
        ]
      : [
          ["Hạng mục", expenseBy.category],
          ["Bộ phận", expenseBy.department],
          [
            "Nhà cung cấp",
            breakdown(
              entries,
              kind,
              (e) => suppliers.get(e.id) || "Không ghi",
              earlier ? sides : null,
            ),
          ],
          ["Phương thức", by((e) => e.payment_method || "Không ghi")],
          ["Chi từ quỹ", by((e) => e.account)],
        ];

  const data: Row[] = heading(
    kind === "income" ? "Tiền thu từ đâu" : "Tiền chi vào đâu",
    `${range.label}. Đơn vị: đồng.${compared ? ` So với ${compared.label}, cùng số ngày.` : ""}`,
  );
  const formatting: Bars = [];
  for (const [name, rows] of sections) {
    const compare = rows.some((row) => row.change);
    data.push(
      [],
      headRow([
        name,
        "!Số khoản",
        "!Số tiền",
        "!Tỷ trọng",
        "!Trung bình / khoản",
        compare ? "!Kỳ so sánh" : "!",
        compare ? "!Tăng / giảm" : "!",
        compare ? "!%" : "!",
      ]),
    );
    const first = data.length + 1;
    for (const row of rows) {
      data.push([
        text(row.label, LINE),
        number(row.count, '#,##0;-#,##0;"–"', LINE),
        money(row.value, LINE),
        number(row.share, PERCENT, LINE),
        money(row.count ? Math.round(row.value / row.count) : 0, LINE),
        ...(row.change
          ? [
              money(row.change.previous, LINE),
              number(row.change.current - row.change.previous, CHANGE, LINE),
              changeRatio(row.change.current, row.change.previous, LINE),
            ]
          : [text("", LINE), text("", LINE), text("", LINE)]),
      ]);
    }
    formatting.push(
      ...bars(4, first, data.length, kind === "income" ? "#9DC3F0" : "#F5B79E"),
    );
    const value = rows.reduce((sum, row) => sum + row.value, 0);
    const count = rows.reduce((sum, row) => sum + row.count, 0);
    const side = (key: "current" | "previous") =>
      rows.reduce((sum, row) => sum + (row.change?.[key] ?? 0), 0);
    data.push([
      text("Tổng cộng", TOTAL),
      number(count, '#,##0;-#,##0;"–"', TOTAL),
      money(value, TOTAL),
      number(value > 0 ? 1 : 0, PERCENT, TOTAL),
      money(count ? Math.round(value / count) : 0, TOTAL),
      ...(compare
        ? [
            money(side("previous"), TOTAL),
            number(side("current") - side("previous"), CHANGE, TOTAL),
            changeRatio(side("current"), side("previous"), TOTAL),
          ]
        : [text("", TOTAL), text("", TOTAL), text("", TOTAL)]),
    ]);
  }
  return {
    sheet: kind === "income" ? "Phân tích thu" : "Phân tích chi",
    data,
    columns: widths(34, 11, 18, 12, 20, 18, 18, 11),
    stickyColumnsCount: 1,
    orientation: "landscape",
    showGridLines: false,
    // The library refuses an empty list.
    ...(formatting.length > 0 ? { conditionalFormatting: formatting } : {}),
  };
}

/**
 * What the screen works out under "Phân tích" (FR-D10): costs against income, what a
 * weekday brings in, what was sold (FR-F25), and the price of each item bought against the
 * period compared with. Null when there is nothing to say.
 */
function deeperSheet({
  range,
  report,
  expenses,
  earlier,
  soldTotals,
}: WorkbookInput): ReportSheet | null {
  const { compared, incomeBy, expenseBy, steadyDays, leftOut } = report;
  const ratios = costRatios(incomeBy.category, expenseBy.category);
  const weekdays = weekdayIncome(steadyDays) ?? [];
  const items = withPrices(itemTotals(expenses), itemTotals(earlier ?? []));
  const sources = soldBySource(
    {
      totals: soldTotals.now,
      entries: inRange(report.entries, range.from, report.lastDay),
    },
    soldTotals.before && report.sides
      ? { totals: soldTotals.before, entries: report.sides.previous }
      : null,
  );
  if (ratios.length + weekdays.length + sources.length + items.length === 0) {
    return null;
  }

  const COLUMNS = 9;
  const line = (cells: Cell[], style: Style = LINE): Row => [
    ...cells,
    ...Array.from({ length: COLUMNS - cells.length }, () => text("", style)),
  ];
  const head = (names: string[]): Row => [
    ...headRow(names),
    ...headRow(Array.from({ length: COLUMNS - names.length }, () => "")),
  ];
  const other = compared ? sentence(compared.label) : "";
  const data: Row[] = heading(
    "Phân tích sâu",
    `${range.label}. Đơn vị: đồng.${compared ? ` So với ${compared.label}, cùng số ngày.` : ""}`,
  );
  const formatting: Bars = [];

  if (ratios.length > 0) {
    // The explanation takes the rest of the line.
    const rest = COLUMNS - 4;
    data.push(
      [],
      [
        ...headRow([
          "Chi phí trên doanh thu",
          "!Kỳ này",
          compared ? `!${other}` : "!",
          compared ? "!Tăng / giảm (điểm %)" : "!",
        ]),
        ...across(text("Cách tính", HEAD), rest),
      ],
    );
    for (const { name, hint, current, previous } of ratios) {
      data.push([
        text(name, LINE),
        ratio(current, PERCENT, LINE),
        compared ? ratio(previous, PERCENT, LINE) : text("", LINE),
        compared && previous !== null
          ? number((current - previous) * 100, "+0.0;-0.0;0.0", LINE)
          : text("", LINE),
        ...across(text(hint, LINE), rest),
      ]);
    }
  }

  if (weekdays.length > 0) {
    data.push(
      [],
      head([
        "Thu theo thứ trong tuần",
        "!Số ngày",
        "!Tổng thu",
        "!Trung bình một ngày",
      ]),
    );
    const first = data.length + 1;
    for (const { label, values } of weekdays) {
      const days = steadyDays.filter(
        ({ date }) => WEEKDAYS[weekdayOf(date)] === label,
      );
      data.push(
        line([
          text(label, LINE),
          number(days.length, "#,##0", LINE),
          money(
            days.reduce((sum, { income }) => sum + income, 0),
            LINE,
          ),
          money(values[0], LINE),
        ]),
      );
    }
    formatting.push(...bars(4, first, data.length, "#9DC3F0"));
    if (leftOut.length > 0) {
      data.push([text(leftOutNote(leftOut), { textColor: GRAY })]);
    }
  }

  for (const { source, items: goods, discount, listed, income } of sources) {
    const compare = goods.some((item) => item.before);
    data.push(
      [],
      head([
        `Món đã bán: ${source}`,
        "!Số lượng",
        "!Thành tiền",
        "!Đơn giá trung bình",
        "Đơn vị",
        "!Số lần bán",
        ...(compare
          ? ["!Số lượng kỳ so sánh", "!Thu thêm / bớt", "!% tiền thu"]
          : []),
      ]),
    );
    const first = data.length + 1;
    for (const item of goods) {
      data.push(
        line([
          text(item.name, LINE),
          quantity(item.quantity, LINE),
          money(item.amount, LINE),
          money(Math.round(item.amount / item.quantity), LINE),
          text(item.unit, LINE),
          number(item.count, "#,##0", LINE),
          ...(item.before
            ? [
                quantity(item.before.quantity, LINE),
                number(item.amount - item.before.amount, CHANGE, LINE),
                changeRatio(item.amount, item.before.amount, LINE),
              ]
            : []),
        ]),
      );
    }
    formatting.push(...bars(3, first, data.length, "#9DC3F0"));
    if (discount.amount > 0) {
      data.push(
        line([
          text("Giảm giá", LINE),
          text("", LINE),
          money(-discount.amount, LINE),
          text("", LINE),
          text("", LINE),
          number(discount.count, "#,##0", LINE),
        ]),
      );
    }
    data.push(
      line(
        [text("Tổng cộng", TOTAL), text("", TOTAL), money(listed, TOTAL)],
        TOTAL,
      ),
    );
    if (listed !== income) {
      data.push([
        text(
          `Các khoản thu có ghi từng món, trong ${formatVND(income)} thu từ ${source}.`,
          { textColor: GRAY },
        ),
      ]);
    }
  }

  if (items.length > 0) {
    data.push(
      [],
      head([
        "Món đã mua",
        "!Số lượng",
        "!Thành tiền",
        "!Đơn giá trung bình",
        "Đơn vị",
        "!Số lần mua",
        ...(earlier
          ? ["!Đơn giá kỳ so sánh", "!Tốn thêm / bớt", "!Đổi giá"]
          : []),
      ]),
    );
    const first = data.length + 1;
    for (const item of items) {
      const known = item.before !== null;
      data.push(
        line([
          text(item.name, LINE),
          quantity(item.quantity, LINE),
          money(item.amount, LINE),
          money(Math.round(item.price), LINE),
          text(item.unit, LINE),
          number(item.count, "#,##0", LINE),
          ...(earlier
            ? [
                known
                  ? money(Math.round(item.before!), LINE)
                  : text("Không mua", { ...LINE, align: "right" }),
                known ? number(item.extra, CHANGE, LINE) : text("", LINE),
                known
                  ? changeRatio(item.price, item.before!, LINE)
                  : text("", LINE),
              ]
            : []),
        ]),
      );
    }
    formatting.push(...bars(3, first, data.length, "#F5B79E"));
    data.push(
      line(
        [
          text("Tổng cộng các món", TOTAL),
          text("", TOTAL),
          money(sumOf(items), TOTAL),
        ],
        TOTAL,
      ),
    );
  }

  return {
    sheet: "Phân tích sâu",
    data,
    columns: widths(38, 13, 18, 22, 16, 13, 20, 18, 12),
    stickyColumnsCount: 1,
    orientation: "landscape",
    showGridLines: false,
    // The library refuses an empty list.
    ...(formatting.length > 0 ? { conditionalFormatting: formatting } : {}),
  };
}

/**
 * A list that can be filtered. The total stands above it: below, sorting
 * would mix it with the rows.
 */
function listSheet(
  sheet: string,
  title: string,
  columns: Array<[name: string, width: number]>,
  /** Column of the amount, counted from 1. */
  amountColumn: number,
  total: number,
  rows: Row[],
): ReportSheet {
  return {
    sheet,
    data: [
      ...heading(title, `${rows.length} dòng. Đơn vị: đồng.`),
      columns.map((_, i) =>
        i === 0
          ? text("Tổng cộng", TOTAL)
          : i === amountColumn - 1
            ? money(total, TOTAL)
            : text("", TOTAL),
      ),
      headRow(columns.map(([name]) => name)),
      ...rows,
    ],
    columns: columns.map(([, width]) => ({ width })),
    stickyRowsCount: 4,
    orientation: "landscape",
    autoFilter: {
      from: { row: 4, column: 1 },
      to: { row: 4 + Math.max(rows.length, 1), column: columns.length },
    },
  };
}

/** How many items a record lists; discounts are none. */
const itemCount = (items: LineItem[] | undefined) =>
  number(goodsOf(items ?? []).length, '0;-0;"–"');

const incomeSheet = (label: string, entries: FinanceEntry[], sold: SoldItems) =>
  listSheet(
    "Khoản thu",
    `Khoản thu ${label}`,
    [
      ["Ngày", 13],
      ["Số phiếu", 16],
      ["Nội dung", 52],
      ["Nguồn thu", 24],
      ["!Số tiền", 18],
      ["Phương thức", 18],
      ["Vào quỹ", 26],
      ["!Số món", 10],
    ],
    5,
    sumOf(entries),
    entries.map((e) => [
      day(e.entry_date),
      text(e.number),
      text(e.description),
      text(e.category),
      money(e.amount),
      text(e.payment_method),
      text(e.account),
      itemCount(sold[e.id]),
    ]),
  );

const expenseSheet = (
  label: string,
  entries: FinanceEntry[],
  bought: Map<string, ExpenseRow>,
) =>
  listSheet(
    "Khoản chi",
    `Khoản chi ${label}`,
    [
      ["Ngày", 13],
      ["Số phiếu", 16],
      ["Nội dung", 52],
      ["Hạng mục", 24],
      ["!Số tiền", 18],
      ["Bộ phận", 18],
      ["Nhà cung cấp", 26],
      ["Phương thức", 18],
      ["Chi từ quỹ", 26],
      ["!Số món", 10],
      ["Người ghi", 22],
    ],
    5,
    sumOf(entries),
    entries.map((e) => {
      const row = bought.get(e.id);
      return [
        day(e.entry_date),
        text(e.number),
        text(e.description),
        text(e.category),
        money(e.amount),
        text(e.department),
        text(row?.supplier_name),
        text(e.payment_method),
        text(e.account),
        itemCount(row?.items),
        text(row?.created_by_name),
      ];
    }),
  );

/** Every item sold or bought, with its price; null when no record lists any. */
function itemsSheet(
  sheet: string,
  title: string,
  entries: FinanceEntry[],
  itemsOf: (id: string) => LineItem[] | undefined,
  /** What else to tell of the record. */
  more: Array<
    [
      name: string,
      width: number,
      valueOf: (entry: FinanceEntry) => string | null | undefined,
    ]
  >,
): ReportSheet | null {
  const lines = entries.flatMap((entry) =>
    (itemsOf(entry.id) ?? []).map((item) => ({
      entry,
      item,
      amount: itemAmount(item),
    })),
  );
  if (lines.length === 0) return null;
  return listSheet(
    sheet,
    title,
    [
      ["Ngày", 13],
      ["Số phiếu", 16],
      ["Tên món", 40],
      ["!Số lượng", 12],
      ["Đơn vị", 10],
      ["!Đơn giá", 16],
      ["!Thành tiền", 18],
      ...more.map(([name, width]): [string, number] => [name, width]),
      ["Nội dung phiếu", 44],
    ],
    7,
    sumOf(lines),
    lines.map(({ entry, item, amount }) => [
      day(entry.entry_date),
      text(entry.number),
      text(item.name),
      quantity(item.quantity),
      text(item.unit),
      money(item.unit_price),
      money(amount),
      ...more.map(([, , valueOf]) => text(valueOf(entry))),
      text(entry.description),
    ]),
  );
}

const unpaidSheet = (label: string, rows: ExpenseRow[]) =>
  listSheet(
    "Chưa chi",
    `Khoản chưa chi ${label} (không tính vào tổng chi)`,
    [
      ["Ngày", 13],
      ["Số phiếu", 16],
      ["Nội dung", 52],
      ["Hạng mục", 24],
      ["!Số tiền", 18],
      ["Bộ phận", 18],
      ["Nhà cung cấp", 26],
      ["Trạng thái", 14],
    ],
    5,
    sumOf(rows),
    rows.map((row) => [
      day(row.expense_date),
      text(row.number),
      text(row.description),
      text(row.category),
      money(row.amount),
      text(row.department),
      text(row.supplier_name),
      text(EXPENSE_STATUS[row.status].label),
    ]),
  );

/** One month on its own: what came in, what went out, and every entry. */
function monthSheet(
  month: Period,
  entries: FinanceEntry[],
  bought: Map<string, ExpenseRow>,
): ReportSheet {
  const t = totals(entries);
  const group = (kind: "income" | "expense", name: string, style: Style) => {
    const rows = breakdown(entries, kind, (e) => e.category, null);
    const place = (value: Cell, share: Cell, rest: Style): Row =>
      kind === "income"
        ? [value, text("", rest), share]
        : [text("", rest), value, share];
    return [
      [
        ...across(text(name, style), 3),
        number(
          rows.reduce((sum, row) => sum + row.count, 0),
          "#,##0",
          style,
        ),
        ...place(money(t[kind], style), text("", style), style),
      ],
      ...rows.map((row): Row => [
        ...across(text(`   ${row.label}`, LINE), 3),
        number(row.count, "#,##0", LINE),
        ...place(
          money(row.value, LINE),
          number(row.share, PERCENT, LINE),
          LINE,
        ),
      ]),
    ];
  };

  const data: Row[] = [
    ...heading(
      `Thu chi ${month.label.toLowerCase()}`,
      `${entries.length} khoản. Đơn vị: đồng.`,
    ),
    [],
    [
      ...across(text("Khoản mục", HEAD), 3),
      ...headRow(["!Số khoản", "!Thu", "!Chi", "!Tỷ trọng"]),
    ],
    ...group("income", "Tổng thu", INCOME_GROUP),
    ...group("expense", "Tổng chi", EXPENSE_GROUP),
    [
      ...across(text("Còn lại (thu − chi)", TOTAL), 3),
      number(entries.length, "#,##0", TOTAL),
      ...across(money(t.net, TOTAL), 2),
      ratio(t.income > 0 ? t.net / t.income : null, PERCENT, TOTAL),
    ],
    [],
    headRow([
      "Ngày",
      "Số phiếu",
      "Nội dung",
      "Khoản mục",
      "!Thu",
      "!Chi",
      "!Lũy kế",
      "Phương thức",
      "Quỹ",
      "Bộ phận",
      "Nhà cung cấp",
    ]),
  ];
  let sum = 0;
  for (const e of entries) {
    const income = e.kind === "income";
    sum += income ? e.amount : -e.amount;
    data.push([
      day(e.entry_date, LINE),
      text(e.number, LINE),
      text(e.description, LINE),
      text(e.category, LINE),
      income ? money(e.amount, LINE) : text("", LINE),
      income ? text("", LINE) : money(e.amount, LINE),
      money(sum, LINE),
      text(e.payment_method, LINE),
      text(e.account, LINE),
      text(e.department, LINE),
      text(bought.get(e.id)?.supplier_name, LINE),
    ]);
  }
  data.push([
    ...across(text("Tổng cộng", TOTAL), 4),
    money(t.income, TOTAL),
    money(t.expense, TOTAL),
    money(t.net, TOTAL),
    ...Array.from({ length: 4 }, () => text("", TOTAL)),
  ]);
  return {
    // A sheet name may not contain a slash.
    sheet: `${month.short}-${month.key.slice(0, 4)}`,
    data,
    columns: widths(13, 16, 46, 24, 18, 18, 18, 18, 26, 18, 26),
    orientation: "landscape",
    showGridLines: false,
  };
}
