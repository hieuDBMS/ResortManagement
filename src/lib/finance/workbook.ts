import type { Cell, Row } from "write-excel-file/node";

import type { Matrix, MatrixRow } from "@/lib/finance/report";
import type { FinanceEntry } from "@/lib/finance/types";

/**
 * The Excel file of the finance report: the table by month and every entry of
 * the period. Amounts and dates are real numbers and dates, so the
 * accountant can sum and filter them.
 */

type DataSheet = {
  sheet: string;
  data: Row[];
  columns: Array<{ width: number }>;
  stickyRowsCount?: number;
};

const MONEY = "#,##0";
const bold = { fontWeight: "bold" } as const;

const text = (value: string): Cell => ({ value, type: String });
const head = (value: string): Cell => ({ ...bold, value, type: String });
const amount = (value: number, strong = false): Cell => ({
  ...(strong ? bold : {}),
  value,
  type: Number,
  format: MONEY,
});

function matrixSheet(label: string, matrix: Matrix): DataSheet {
  const line = (row: MatrixRow, strong = false): Row => [
    strong ? head(row.label) : text(row.label),
    ...row.values.map((value) => amount(value, strong)),
    amount(row.total, true),
  ];
  const { totals } = matrix;
  return {
    sheet: "Theo tháng",
    data: [
      [head(`Báo cáo thu chi: ${label}`)],
      [text("Đơn vị: đồng")],
      [head("Khoản mục"), ...matrix.months.map(head), head("Tổng")],
      ...matrix.income.map((row) => line(row)),
      line(totals.income, true),
      ...matrix.expense.map((row) => line(row)),
      line(totals.expense, true),
      ...(matrix.beforeCapital ? [line(matrix.beforeCapital)] : []),
      line(totals.net, true),
    ],
    columns: [
      { width: 34 },
      ...matrix.months.map(() => ({ width: 16 })),
      { width: 18 },
    ],
  };
}

function entriesSheet(entries: FinanceEntry[]): DataSheet {
  return {
    sheet: "Chi tiết",
    data: [
      [
        "Ngày",
        "Số chứng từ",
        "Loại",
        "Hạng mục",
        "Bộ phận",
        "Phương thức",
        "Tài khoản",
        "Mô tả",
        "Số tiền",
      ].map(head),
      ...entries.map((e): Row => [
        {
          value: new Date(`${e.entry_date}T00:00:00Z`),
          type: Date,
          format: "dd/mm/yyyy",
        },
        text(e.number),
        text(e.kind === "income" ? "Thu" : "Chi"),
        text(e.category),
        text(e.department ?? ""),
        text(e.payment_method ?? ""),
        text(e.account),
        text(e.description),
        amount(e.amount),
      ]),
    ],
    columns: [12, 16, 8, 24, 16, 16, 24, 60, 16].map((width) => ({ width })),
    stickyRowsCount: 1,
  };
}

export function reportSheets(
  label: string,
  matrix: Matrix,
  entries: FinanceEntry[],
): DataSheet[] {
  return [matrixSheet(label, matrix), entriesSheet(entries)];
}
