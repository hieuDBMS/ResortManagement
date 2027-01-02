import type { Cell, Row } from "write-excel-file/node";

import { dayMonth, WEEKDAYS, weekdayOf } from "@/lib/calendar";
import { totalOf, type DepartmentTotal } from "@/lib/finance/boss";
import { BOOKS } from "@/lib/finance/books";
import {
  dayTitle,
  paidInto,
  type PeriodSheet,
  type SheetSide,
} from "@/lib/finance/period-sheet";
import type { Comparison } from "@/lib/finance/range";
import type { FinanceReport } from "@/lib/finance/report-data";
import { RESULT, type Result } from "@/lib/finance/result";
import {
  across,
  bars,
  CHANGE,
  changeRatio,
  EXPENSE,
  EXPENSE_GROUP,
  GRAY,
  HEAD,
  heading,
  headRow,
  INCOME,
  INCOME_GROUP,
  INK,
  LINE,
  link,
  money,
  number,
  PERCENT,
  result,
  text,
  TOTAL,
  widths,
  type Bars,
  type ReportSheet,
  type Style,
} from "@/lib/finance/workbook-cells";
import { targetRows } from "@/lib/finance/workbook-target";
import { formatDate } from "@/lib/format";
import {
  isUnpriced,
  reportTotals,
  type PeriodStock,
  type StockLine,
} from "@/lib/inventory/report";

/**
 * The first sheets of the Excel file of one day or one week (FR-D12): the funds, every
 * income and expense in the column of the fund it went through, with a link to the
 * picture of its bill, and the stock.
 */

const COLUMNS = 5;
export const note = (value: string): Row =>
  across(text(value, { textColor: GRAY, wrap: true }), COLUMNS);

/**
 * Under the total of the funds: what no fund paid, a row for every department (FR-F30).
 * The expenses are in the fourth column.
 */
export const besideRows = (departments: DepartmentTotal[]): Row[] =>
  departments.length === 0
    ? []
    : [
        note("Không tính vào quỹ: các bộ phận đã chi, sếp trả cuối tháng, gồm"),
        ...departments.map(({ name, total }): Row => [
          text(name, LINE),
          text("", LINE),
          text("", LINE),
          money(total, { ...LINE, textColor: EXPENSE }),
          text("", LINE),
        ]),
      ];

/**
 * What every department brought in and spent (FR-D15), in five columns. One department alone
 * would only repeat the totals of its area.
 */
export function resultRows(results: Result[]): Row[] {
  if (results.length < 2) return [];
  const sum = (of: (row: Result) => number) =>
    results.reduce((total, row) => total + of(row), 0);
  const line = (
    name: string,
    row: Pick<Result, "income" | "expense" | "net">,
    style: Style,
  ): Row => [
    text(name, style),
    money(row.income, { ...style, textColor: INCOME }),
    money(row.expense, { ...style, textColor: EXPENSE }),
    result(row.net, { ...style, fontWeight: "bold" }),
    text("", style),
  ];
  return [
    [],
    headRow(["Lãi lỗ theo bộ phận", "!Thu", "!Chi", `!${RESULT}`, "!"]),
    ...results.map((row) => line(row.name, row, LINE)),
    line(
      "Cộng tất cả",
      {
        income: sum(({ income }) => income),
        expense: sum(({ expense }) => expense),
        net: sum(({ net }) => net),
      },
      TOTAL,
    ),
  ];
}

/**
 * What a book without funds has in place of them (FR-F29): what came in and was spent, and
 * how much of it the boss pays back.
 */
function totalRows({ income, expense, beside }: PeriodSheet): Row[] {
  const countOf = ({ days }: SheetSide) =>
    days.reduce((sum, { lines }) => sum + lines.length, 0);
  const line = (name: string, amount: Cell, count: Cell, style: Style): Row => [
    text(name, style),
    amount,
    count,
    text("", style),
    text("", style),
  ];
  return [
    headRow(["Thu chi", "!Số tiền", "!Số khoản", "!", "!"]),
    line(
      "Tổng thu",
      money(income.total, { ...LINE, textColor: INCOME }),
      number(countOf(income), "#,##0", LINE),
      LINE,
    ),
    line(
      "Tổng chi",
      money(expense.total, { ...LINE, textColor: EXPENSE }),
      number(countOf(expense), "#,##0", LINE),
      LINE,
    ),
    ...(beside.length === 0
      ? []
      : [
          line(
            "Trong đó sếp trả cuối tháng",
            money(totalOf(beside), LINE),
            text("", LINE),
            LINE,
          ),
        ]),
    line(
      `${RESULT} (thu − chi)`,
      result(income.total - expense.total, TOTAL),
      text("", TOTAL),
      TOTAL,
    ),
  ];
}

/** Rows left free for the chart of a week. */
const CHART_ROWS = 17;

export function fundsSheet({
  sheet,
  report: { compared, insights, incomeBy, expenseBy, entries },
  comparison,
  today,
  resort,
}: {
  sheet: PeriodSheet;
  report: Pick<
    FinanceReport,
    "compared" | "insights" | "incomeBy" | "expenseBy" | "entries"
  >;
  comparison: Comparison;
  today: string;
  /** Name of the resort, above the title. */
  resort: string;
}): ReportSheet {
  const { funds, total, unit, days, unpaid } = sheet;
  const { funds: hasFunds } = BOOKS[sheet.book];
  const title = heading(
    sheet.title,
    `${sheet.subtitle}. Xuất ngày ${formatDate(today)}. Đơn vị: đồng.`,
  );
  const fund = (name: string, row: PeriodSheet["total"], style: Style): Row => [
    text(name, style),
    money(row.opening, style),
    money(row.income, { ...style, textColor: INCOME }),
    money(row.expense, { ...style, textColor: EXPENSE }),
    money(row.closing, { ...style, fontWeight: "bold" }),
  ];
  const data: Row[] = [
    [text(resort, { fontWeight: "bold", textColor: GRAY })],
    ...title,
    [],
    ...(hasFunds
      ? [
          headRow([
            "Quỹ",
            `!Số dư đầu ${unit}`,
            "!Thu",
            "!Chi",
            `!Số dư cuối ${unit}`,
          ]),
          ...funds.map((row) => fund(row.name, row, LINE)),
          fund("Tổng các quỹ", total, TOTAL),
          ...sheet.notes.map(note),
          ...besideRows(sheet.beside),
        ]
      : totalRows(sheet)),
  ];
  if (unpaid.count > 0) {
    data.push(
      note(
        `Chưa tính ${unpaid.count} khoản đã ghi nhưng chưa chi, ở trang "Chưa chi".`,
      ),
    );
  }

  data.push(...targetRows(sheet.target), ...resultRows(sheet.results));

  if (compared) {
    const before = compared.previous;
    const known = before.income > 0 || before.expense > 0;
    data.push(
      [],
      headRow([
        "So sánh",
        `!${unit === "ngày" ? "Ngày này" : "Tuần này"}`,
        `!${compared.label.charAt(0).toUpperCase()}${compared.label.slice(1)}`,
        "!Tăng / giảm",
        "!%",
      ]),
    );
    for (const [name, key, style] of [
      ["Tổng thu", "income", LINE],
      ["Tổng chi", "expense", LINE],
      [`${RESULT} (thu − chi)`, "net", TOTAL],
    ] as const) {
      const now = compared.current[key];
      const amount = key === "net" ? result : money;
      data.push([
        text(name, style),
        amount(now, style),
        amount(before[key], style),
        number(now - before[key], CHANGE, style),
        changeRatio(now, before[key], style),
      ]);
    }
    if (!known) data.push(note(`Chưa ghi khoản nào ${compared.label}.`));
    else if (unit === "tuần" && comparison) {
      data.push(
        note(
          `So sánh cùng số ngày: ${formatDate(comparison.from)} – ${formatDate(comparison.to)}.`,
        ),
      );
    }
  }

  if (insights.length > 0) {
    data.push([], across(text("Điểm cần chú ý", HEAD), COLUMNS));
    for (const { title: what, detail } of insights) {
      data.push(
        across(text(`${what}. ${detail}`, { ...LINE, wrap: true }), COLUMNS),
      );
    }
  }

  const formatting: Bars = [];
  let chart: ReportSheet["chart"];
  if (unit === "tuần" && entries.length > 0) {
    const chartAt = data.length + 2;
    if (days.length > 1) {
      data.push(...Array.from({ length: CHART_ROWS }, () => []));
    }
    data.push(
      [],
      headRow([
        "Từng ngày",
        "!Thu",
        "!Chi",
        `!${RESULT}`,
        hasFunds ? "!Số dư cuối ngày" : "!",
      ]),
    );
    const first = data.length + 1;
    for (const { date, income, expense, closing } of days) {
      data.push([
        text(dayTitle(date), LINE),
        money(income, LINE),
        money(expense, LINE),
        result(income - expense, LINE),
        hasFunds ? money(closing, LINE) : text("", LINE),
      ]);
    }
    const { income, expense } = sheet;
    data.push([
      text("Cả tuần", TOTAL),
      money(income.total, TOTAL),
      money(expense.total, TOTAL),
      result(income.total - expense.total, TOTAL),
      hasFunds ? money(total.closing, TOTAL) : text("", TOTAL),
    ]);
    if (days.length > 1) {
      chart = {
        title: "Thu và chi theo ngày",
        anchor: { row: chartAt, column: 1 },
        width: 760,
        height: 280,
        rows: { from: first, to: first + days.length - 1 },
        labels: {
          column: "A",
          values: days.map(({ date }) => dayTitle(date)),
        },
        series: [
          {
            name: "Thu",
            color: INCOME.slice(1),
            column: "B",
            values: days.map(({ income }) => income),
          },
          {
            name: "Chi",
            color: EXPENSE.slice(1),
            column: "C",
            values: days.map(({ expense }) => expense),
          },
        ],
      };
    }
  }

  for (const [name, rows, color] of [
    ["Thu theo nguồn", incomeBy.category, "#9DC3F0"],
    ["Chi theo hạng mục", expenseBy.category, "#F5B79E"],
  ] as const) {
    const present = rows.filter((row) => row.value !== 0);
    if (present.length === 0) continue;
    data.push([], headRow([name, "!Số tiền", "!Tỷ trọng", "!Số khoản", "!"]));
    const first = data.length + 1;
    for (const row of present) {
      data.push([
        text(row.label, LINE),
        money(row.value, LINE),
        number(row.share, PERCENT, LINE),
        number(row.count, "#,##0", LINE),
        text("", LINE),
      ]);
    }
    formatting.push(...bars(2, first, data.length, color));
  }

  return {
    sheet: hasFunds ? "Báo cáo quỹ" : "Báo cáo thu chi",
    data,
    columns: widths(34, 20, 20, 20, 22),
    showGridLines: false,
    ...(chart ? { chart } : {}),
    // The library refuses an empty list.
    ...(formatting.length > 0 ? { conditionalFormatting: formatting } : {}),
  };
}

const NUMBER_CELL: Style = { align: "center", alignVertical: "top" };

/** Every income or expense, with one column of amounts for every fund it went through. */
export function linesSheet(
  sheet: PeriodSheet,
  kind: "income" | "expense",
  /** Address of the pictures of a record, or null to leave the links out. */
  billUrl: (id: string) => string,
): ReportSheet {
  const { total, days, columns }: SheetSide = sheet[kind];
  const income = kind === "income";
  const count = days.reduce((sum, day) => sum + day.lines.length, 0);
  const names = [
    "STT",
    "Số phiếu",
    "Nội dung",
    income ? "Nguồn thu" : "Hạng mục",
    ...columns.map(({ name }) => `!${name}`),
    ...(columns.length === 1 ? [] : ["!Tổng cộng"]),
    "Hóa đơn",
    income
      ? "Phương thức"
      : BOOKS[sheet.book].departments
        ? "Nhà cung cấp · Bộ phận"
        : "Nhà cung cấp",
    "Các món",
  ];
  const TOP: Style = { ...LINE, alignVertical: "top" };
  /** The amounts of one or many lines, then their sum when it is not the only column. */
  const amounts = (
    valueOf: (column: SheetSide["columns"][number]) => number,
    sum: number,
    style: Style,
  ): Cell[] => [
    ...columns.map((column) => money(valueOf(column), style)),
    ...(columns.length === 1 ? [] : [money(sum, style)]),
  ];
  const data: Row[] = [
    ...heading(
      income ? "Chi tiết thu tiền" : "Chi tiết chi tiền",
      `${sheet.period}. ${count} khoản. Đơn vị: đồng.`,
    ),
    headRow(names),
  ];
  let position = 0;
  for (const day of days) {
    if (sheet.unit === "tuần") {
      const style = income ? INCOME_GROUP : EXPENSE_GROUP;
      data.push([
        ...across(text(dayTitle(day.date), style), 4),
        ...amounts(
          (column) =>
            day.lines.reduce((sum, line) => sum + paidInto(line, column), 0),
          day.total,
          style,
        ),
        text("", style),
        text("", style),
        text("", style),
      ]);
    }
    for (const line of day.lines) {
      position += 1;
      data.push([
        number(position, "0", { ...TOP, ...NUMBER_CELL }),
        text(line.number, TOP),
        text(line.description, { ...TOP, wrap: true }),
        text(line.category, { ...TOP, wrap: true }),
        ...amounts((column) => paidInto(line, column), line.amount, TOP),
        line.photos > 0
          ? link("Xem hóa đơn", billUrl(line.id), TOP)
          : text("", TOP),
        text(line.party, { ...TOP, wrap: true }),
        text(line.detail, { ...TOP, wrap: true }),
      ]);
    }
  }
  if (count === 0) {
    data.push([
      text("", LINE),
      ...across(
        text(
          `${sheet.unit === "ngày" ? "Ngày" : "Tuần"} này không có khoản ${income ? "thu" : "chi"} nào.`,
          { ...LINE, textColor: GRAY },
        ),
        names.length - 1,
      ),
    ]);
  }
  data.push([
    ...across(text("Tổng cộng", TOTAL), 4),
    ...amounts(
      (column) =>
        days
          .flatMap((day) => day.lines)
          .reduce((sum, line) => sum + paidInto(line, column), 0),
      total,
      TOTAL,
    ),
    // Without a line there is no fund either, and so no column of amounts.
    text("", TOTAL),
    text("", TOTAL),
    text("", TOTAL),
  ]);
  return {
    sheet: income ? "Chi tiết thu" : "Chi tiết chi",
    data,
    columns: widths(
      6,
      16,
      40,
      20,
      ...columns.map(() => 18),
      ...(columns.length === 1 ? [] : [18]),
      14,
      26,
      46,
    ),
    stickyRowsCount: 3,
    orientation: "landscape",
    showGridLines: false,
  };
}

const stockNumber = (value: number, style: Style = LINE): Cell =>
  number(
    value,
    Number.isInteger(value)
      ? '#,##0;[Red]-#,##0;"–"'
      : '#,##0.###;[Red]-#,##0.###;"–"',
    style,
  );

const GROUP: Style = {
  fontWeight: "bold",
  backgroundColor: "#E8EDF3",
  textColor: INK,
};

const byCategory = (lines: StockLine[]): Array<[string, StockLine[]]> =>
  [...new Set(lines.map((line) => line.category))].map((category) => [
    category,
    lines.filter((line) => line.category === category),
  ]);

/** A number still, for sums and filters, that reads "Hết" when nothing is left. */
const whatIsLeft = (value: number, style: Style) =>
  number(
    value,
    `${Number.isInteger(value) ? "#,##0" : "#,##0.###"};-#,##0.###;"Hết"`,
    style,
  );

/** What was left of every item, one column for each evening of a week. */
export function eveningsSheet(
  sheet: PeriodSheet,
  { days, lines }: PeriodStock,
): ReportSheet {
  const span = days.length + 2;
  const data: Row[] = [
    ...heading(
      "Hàng còn lại cuối mỗi ngày",
      `${sheet.period}. Tất cả kho. Ngày có nhập, xuất được in đậm.`,
    ),
    headRow([
      "Mặt hàng",
      "Đơn vị",
      ...days.map((day) => `!${WEEKDAYS[weekdayOf(day)]} ${dayMonth(day)}`),
    ]),
  ];
  for (const [category, own] of byCategory(lines)) {
    data.push(across(text(category, GROUP), span));
    for (const line of own) {
      data.push([
        text(line.name, LINE),
        text(line.unit, LINE),
        ...line.evenings.map((value, index) => {
          if (value === null) return text("", LINE);
          const before =
            index > 0 ? line.evenings[index - 1] : line.opening_quantity;
          return whatIsLeft(
            value,
            value === before ? LINE : { ...LINE, fontWeight: "bold" },
          );
        }),
      ]);
    }
  }
  return {
    sheet: "Tồn từng ngày",
    data,
    columns: widths(36, 10, ...days.map(() => 12)),
    stickyRowsCount: 3,
    showGridLines: false,
  };
}

/** Opening stock, in, out and closing stock of every item, by category. */
export function stockSheet(
  sheet: PeriodSheet,
  lines: StockLine[],
): ReportSheet {
  const { unit } = sheet;
  const SPAN = 9;
  const data: Row[] = [
    ...heading(
      "Báo cáo hàng tồn",
      `${sheet.period}. Tất cả kho, giá trị theo giá vốn (đồng).`,
    ),
    headRow([
      "Mặt hàng",
      "Đơn vị",
      `!Tồn đầu ${unit}`,
      "!Nhập",
      "!Xuất",
      `!Tồn cuối ${unit}`,
      "!Giá trị tồn cuối",
      "Tức là",
      "Nhập, xuất vì",
    ]),
  ];
  for (const [category, own] of byCategory(lines)) {
    data.push([
      ...across(text(category, GROUP), SPAN - 3),
      money(reportTotals(own).closing, GROUP),
      text("", GROUP),
      text("", GROUP),
    ]);
    for (const line of own) {
      data.push([
        text(line.name, LINE),
        text(line.unit, LINE),
        stockNumber(line.opening_quantity),
        stockNumber(line.in_quantity),
        stockNumber(line.out_quantity),
        whatIsLeft(line.closing_quantity, { ...LINE, fontWeight: "bold" }),
        isUnpriced(line)
          ? text("Chưa có giá", { ...LINE, align: "right", textColor: GRAY })
          : money(line.closing_value, LINE),
        text(line.packs, LINE),
        text(line.why, LINE),
      ]);
    }
  }
  data.push([
    ...across(text("Tổng giá trị hàng tồn", TOTAL), SPAN - 3),
    money(reportTotals(lines).closing, TOTAL),
    text("", TOTAL),
    text("", TOTAL),
  ]);
  return {
    sheet: "Hàng tồn",
    data,
    columns: widths(36, 10, 15, 13, 13, 15, 20, 18, 34),
    orientation: "landscape",
    stickyRowsCount: 3,
    showGridLines: false,
  };
}
