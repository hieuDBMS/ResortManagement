import type { Cell, Row } from "write-excel-file/node";

import { WEEKDAYS, weekdayOf } from "@/lib/calendar";
import { EXPENSE_STATUS } from "@/lib/domain";
import {
  costRatios,
  itemTotals,
  leftOutNote,
  soldBySource,
  withPrices,
} from "@/lib/finance/analysis";
import { BOOKS } from "@/lib/finance/books";
import { besideFunds, totalOf } from "@/lib/finance/boss";
import { fundOf, insteadNote, shortText } from "@/lib/finance/cash-first";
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
import { type PeriodSheet } from "@/lib/finance/period-sheet";
import {
  breakdown,
  byAccount,
  inRange,
  totals,
  type BreakdownRow,
  type MatrixRow,
} from "@/lib/finance/report";
import type { FinanceReport } from "@/lib/finance/report-data";
import type { RevenueTarget } from "@/lib/finance/target";
import { hasWages, RESULT, resultsByDepartment } from "@/lib/finance/result";
import type {
  AccountBalance,
  ExpenseRow,
  FinanceEntry,
  SoldItems,
  SoldTotal,
} from "@/lib/finance/types";
import {
  across,
  bars,
  CHANGE,
  changeRatio,
  day,
  EXPENSE,
  EXPENSE_GROUP,
  finished,
  GRAY,
  HEAD,
  heading,
  headRow,
  INCOME,
  INCOME_GROUP,
  LINE,
  link,
  money,
  number,
  PERCENT,
  quantity,
  ratio,
  result,
  sumOf,
  text,
  TOTAL,
  widths,
  type Bars,
  type ReportSheet,
  type Style,
} from "@/lib/finance/workbook-cells";
import {
  eveningsSheet,
  besideRows,
  fundsSheet,
  linesSheet,
  note as noteRow,
  resultRows,
  stockSheet,
} from "@/lib/finance/workbook-day";
import { targetRows, targetSheet } from "@/lib/finance/workbook-target";
import { formatDate, formatVND } from "@/lib/format";
import { RESORT_NAME } from "@/lib/resort";

/**
 * The Excel file of the finance report (FR-D08). Amounts and dates are real
 * numbers and dates, so the accountant can sum and filter them. Totals are
 * values, not formulas: the preview of a phone shows a formula as empty.
 */

export type WorkbookInput = {
  range: ReportRange;
  comparison: Comparison;
  today: string;
  report: Pick<
    FinanceReport,
    | "book"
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
  /** Pictures of the bill, by the id of the income or expense (FR-F26). */
  photos: Record<string, readonly unknown[]>;
  /** Address of the page that shows those of one record. */
  billUrl: (id: string) => string;
  /** Of one day or one week (FR-D12): it has sheets of its own. */
  sheet: PeriodSheet | null;
  /** What came in against the pay (FR-D17). */
  target: RevenueTarget | null;
};

const DEPARTMENT: [name: string, width: number] = ["Bộ phận", 18];

/** What is said of a department, left out of a book where all have the same one. */
const ofDepartments = <T>({ report }: Pick<WorkbookInput, "report">, one: T) =>
  BOOKS[report.book].departments ? [one] : [];
/** The fund of an income, left out of a book where all money comes to one place. */
const ofFunds = <T>({ report }: Pick<WorkbookInput, "report">, one: T) =>
  BOOKS[report.book].funds ? [one] : [];
/** What an expense names: its fund, or who pays it. */
const payerOf = ({ report }: Pick<WorkbookInput, "report">) =>
  BOOKS[report.book].payer;

/** Every sheet of the file, most important first. */
export function reportSheets(input: WorkbookInput): ReportSheet[] {
  const { range, report, expenses, sold, sheet: period, target } = input;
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
  if (period) {
    return [
      fundsSheet({ ...input, sheet: period, resort: RESORT_NAME }),
      linesSheet(period, "income", input.billUrl),
      linesSheet(period, "expense", input.billUrl),
      ...(period.stock.lines.length > 0
        ? [
            stockSheet(period, period.stock.lines),
            ...(period.stock.days.length > 1
              ? [eveningsSheet(period, period.stock)]
              : []),
          ]
        : []),
      ...(soldItems ? [soldItems] : []),
      ...(boughtItems ? [boughtItems] : []),
      ...(unpaid.length > 0 ? [unpaidSheet(input, unpaid)] : []),
      ...(range.kind === "week"
        ? [analysisSheet(input, "income"), analysisSheet(input, "expense")]
        : []),
    ].map(finished);
  }
  const deeper = deeperSheet(input);
  const months = monthsOf(range);

  const sheets = [
    overviewSheet(input),
    ...(target ? [targetSheet(target, range)] : []),
    matrixSheet(input),
    daySheet(input),
    analysisSheet(input, "income"),
    analysisSheet(input, "expense"),
    ...(deeper ? [deeper] : []),
    incomeSheet(input, incomes),
    ...(soldItems ? [soldItems] : []),
    expenseSheet(input, paid, bought),
    ...(boughtItems ? [boughtItems] : []),
    ...(unpaid.length > 0 ? [unpaidSheet(input, unpaid)] : []),
    ...(months.length > 1
      ? months.flatMap((month) => {
          const rows = inRange(report.entries, month.from, month.to);
          return rows.length > 0
            ? [monthSheet(input, month, rows, bought)]
            : [];
        })
      : []),
  ];
  return sheets.map(finished);
}

/** Whoever reads the profit has to know what it leaves out. */
const NO_WAGES =
  "Lãi / lỗ là thu trừ chi đã ghi sổ. Kỳ này chưa có khoản lương nào trong chi.";

/** Rows left free for the chart, a little more than its height. */
const CHART_ROWS = 19;

function overviewSheet({
  range,
  comparison,
  today,
  report: r,
  balances,
  target,
}: WorkbookInput): ReportSheet {
  const { current, compared } = r;
  const hasPrevious =
    compared && (compared.previous.income > 0 || compared.previous.expense > 0);
  const figure = (
    label: string,
    key: "income" | "expense" | "net",
    style: Style = LINE,
    amount = money,
  ): Row => [
    text(label, style),
    amount(current[key], style),
    ...(compared && hasPrevious
      ? [
          amount(compared.previous[key], style),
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

  const owed = totalOf(besideFunds(r.entries));
  const data: Row[] = [
    ...heading(
      `${BOOKS[r.book].report.title} ${range.label}`,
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
    ...(BOOKS[r.book].funds || owed === 0
      ? []
      : [only("Trong đó sếp trả cuối tháng", money(owed, LINE))]),
    figure(`${RESULT} (thu − chi)`, "net", TOTAL, result),
    [
      text("Tỷ lệ lãi / tổng thu", LINE),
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
            `${RESULT} trước đầu tư tài sản`,
            result(current.net + r.capital, LINE),
          ),
        ]
      : []),
    only("Thu trung bình mỗi ngày", money(Math.round(r.averageIncome), LINE)),
    only("Số khoản thu chi", number(r.entries.length, "#,##0", LINE)),
  ];
  const note = (value: string) => data.push(noteRow(value));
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

  const { departments, funds: hasFunds } = BOOKS[r.book];
  if (departments && current.expense > 0 && !hasWages(r.entries)) {
    note(NO_WAGES);
  }
  data.push(...targetRows(target), ...resultRows(resultsByDepartment(r)));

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

  if (hasFunds) {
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
    const beside = besideFunds(r.entries);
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
      money(current.expense - totalOf(beside), TOTAL),
      text("", TOTAL),
    ]);
    for (const { name, short } of open) {
      if (short > 0) note(`${name}: ${shortText(short)}.`);
    }
    const instead = insteadNote(r.entries);
    if (instead) note(instead);
    data.push(...besideRows(beside));
  }

  if (series.length > 0) {
    data.push(
      [],
      headRow([`Thu chi theo ${r.unit}`, "!Thu", "!Chi", `!${RESULT}`, "!"]),
    );
  }
  const first = data.length + 1;
  for (const { label, values } of series) {
    data.push([
      text(label, LINE),
      money(values[0], LINE),
      money(values[1], LINE),
      result(values[0] - values[1], LINE),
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
        ["day", "week", "month"].includes(range.kind)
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
        text("Tỷ lệ lãi / tổng thu", LINE),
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
      `!${RESULT}`,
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
        result(t.net, LINE),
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
      result(t.net, TOTAL),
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
          ...ofFunds<[string, BreakdownRow[]]>({ report }, [
            "Vào quỹ",
            by((e) => e.account),
          ]),
        ]
      : [
          ["Hạng mục", expenseBy.category],
          ...ofDepartments<[string, BreakdownRow[]]>({ report }, [
            "Bộ phận",
            expenseBy.department,
          ]),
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
          [payerOf({ report }).label, by((e) => e.account)],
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

/** A link to the pictures of the bill, where there are any. */
const billCell = (
  { photos, billUrl }: Pick<WorkbookInput, "photos" | "billUrl">,
  id: string,
): Cell => (photos[id]?.length ? link("Xem hóa đơn", billUrl(id)) : text(""));

const incomeSheet = (input: WorkbookInput, entries: FinanceEntry[]) =>
  listSheet(
    "Khoản thu",
    `Khoản thu ${input.range.label}`,
    [
      ["Ngày", 13],
      ["Số phiếu", 16],
      ["Nội dung", 52],
      ["Nguồn thu", 24],
      ["!Số tiền", 18],
      ["Phương thức", 18],
      ...ofFunds<[string, number]>(input, ["Vào quỹ", 26]),
      ["!Số món", 10],
      ["Hóa đơn", 14],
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
      ...ofFunds(input, text(fundOf(e))),
      itemCount(input.sold[e.id]),
      billCell(input, e.id),
    ]),
  );

const expenseSheet = (
  input: WorkbookInput,
  entries: FinanceEntry[],
  bought: Map<string, ExpenseRow>,
) =>
  listSheet(
    "Khoản chi",
    `Khoản chi ${input.range.label}`,
    [
      ["Ngày", 13],
      ["Số phiếu", 16],
      ["Nội dung", 52],
      ["Hạng mục", 24],
      ["!Số tiền", 18],
      ...ofDepartments(input, DEPARTMENT),
      ["Nhà cung cấp", 26],
      ["Phương thức", 18],
      [payerOf(input).label, 38],
      ["!Số món", 10],
      ["Người ghi", 22],
      ["Hóa đơn", 14],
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
        ...ofDepartments(input, text(e.department)),
        text(row?.supplier_name),
        text(e.payment_method),
        text(fundOf(e)),
        itemCount(row?.items),
        text(row?.created_by_name),
        billCell(input, e.id),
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

const unpaidSheet = (input: WorkbookInput, rows: ExpenseRow[]) =>
  listSheet(
    "Chưa chi",
    `Khoản chưa chi ${input.range.label} (không tính vào tổng chi)`,
    [
      ["Ngày", 13],
      ["Số phiếu", 16],
      ["Nội dung", 52],
      ["Hạng mục", 24],
      ["!Số tiền", 18],
      ...ofDepartments(input, DEPARTMENT),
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
      ...ofDepartments(input, text(row.department)),
      text(row.supplier_name),
      text(EXPENSE_STATUS[row.status].label),
    ]),
  );

/** One month on its own: what came in, what went out, and every entry. */
function monthSheet(
  input: WorkbookInput,
  month: Period,
  entries: FinanceEntry[],
  bought: Map<string, ExpenseRow>,
): ReportSheet {
  const t = totals(entries);
  const hasFunds = BOOKS[input.report.book].funds;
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
      ...across(text(`${RESULT} (thu − chi)`, TOTAL), 3),
      number(entries.length, "#,##0", TOTAL),
      ...across(result(t.net, TOTAL), 2),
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
      payerOf(input).short,
      ...ofDepartments(input, DEPARTMENT[0]),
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
      text(e.kind === "income" && !hasFunds ? "" : fundOf(e), LINE),
      ...ofDepartments(input, text(e.department, LINE)),
      text(bought.get(e.id)?.supplier_name, LINE),
    ]);
  }
  data.push([
    ...across(text("Tổng cộng", TOTAL), 4),
    money(t.income, TOTAL),
    money(t.expense, TOTAL),
    money(t.net, TOTAL),
    ...[1, 1, ...ofDepartments(input, 1), 1].map(() => text("", TOTAL)),
  ]);
  return {
    // A sheet name may not contain a slash.
    sheet: `${month.short}-${month.key.slice(0, 4)}`,
    data,
    columns: widths(
      ...[13, 16, 46, 24, 18, 18, 18, 18, 38],
      ...ofDepartments(input, DEPARTMENT[1]),
      26,
    ),
    orientation: "landscape",
    showGridLines: false,
  };
}
